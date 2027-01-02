import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { ProjectDetector } from "@qualis/core";
import { findExecutable } from "@qualis/plugin-api";
import type { CoverageMeasures, Report } from "@qualis/schema";
import { EXIT, main, readConfig, readIndex, readReport } from "./cli-test-kit.js";
import { LayoutConfig } from "../src/solution/layout-config.js";
import { LayoutQuestion } from "../src/solution/layout-question.js";
import type { Prompt } from "../src/terminal/prompt.js";

const askLayout = LayoutQuestion.ask.bind(LayoutQuestion);
const saveChoice = LayoutConfig.save.bind(LayoutConfig);
const detectProjects = ProjectDetector.detect.bind(ProjectDetector);

/** The report of a project with coverage, and an index whose projects all have a report. */
type AnalysedReport = Report & { measures: { overall: { coverage: CoverageMeasures } } };
type WrittenIndex = { name: string; members: [Member, ...Member[]] };
type Member = { path: string; key: string; report: string };

const roots: string[] = [];

afterAll(() => {
  for (const r of roots) {
    rmSync(r, { recursive: true, force: true });
  }
});

/** An npm workspaces monorepo like the one that prompted the feature: coverage only in packages/core. */
function monorepo(config?: object): string {
  const root = mkdtempSync(path.join(tmpdir(), "qualis-solution-"));

  roots.push(root);
  const write = (file: string, content: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };

  write("package.json", JSON.stringify({ name: "gitcat", private: true, workspaces: ["packages/*"] }));

  for (const name of ["core", "desktop", "website"]) {
    write(`packages/${name}/package.json`, JSON.stringify({ name: `@gitcat/${name}` }));

    write(
      `packages/${name}/src/index.ts`,
      "export function f(a: number): number {\n  if (a > 1) return a;\n  return 0;\n}\n",
    );
  }

  write("packages/website/src/run.js", "export const run = (code) => eval(code);\n");
  write("packages/core/coverage/lcov.info", "SF:src/index.ts\nDA:1,1\nDA:2,1\nDA:3,0\nend_of_record\n");

  write(
    "qualis.config.json",
    JSON.stringify({
      ...config,
      coverage: { reports: ["coverage/lcov.info"] },
      newCode: { reference: null },
      qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] },
    }),
  );

  return root;
}

function capture() {
  let out = "";
  let err = "";

  vi.spyOn(process.stdout, "write").mockImplementation((s) => ((out += String(s)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((s) => ((err += String(s)), true));

  return { out: () => out, err: () => err };
}

const prompt = (answers: string[]): Prompt & { text: string } => {
  const p = {
    text: "",
    ask: (q: string) => {
      p.text += q;

      return Promise.resolve(answers.shift() ?? "");
    },
    write: (t: string) => {
      p.text += t;
    },
    close: () => undefined,
  };

  return p;
};

describe("qualis analyze on a folder with several projects", () => {
  it("exits with 2 without a terminal and without a saved choice", async () => {
    const root = monorepo();
    const io = capture();

    try {
      expect(await main(["analyze", root])).toBe(EXIT.error);
    } finally {
      vi.restoreAllMocks();
    }

    expect(io.err()).toContain("this folder contains 3 projects (packages/core, packages/desktop, packages/website)");
    expect(io.err()).toContain("--as project | --as solution");
    expect(existsSync(path.join(root, ".qualis"))).toBe(false);
  });

  it("analyses each project with its own coverage report and writes solution.json", async () => {
    const root = monorepo();
    const io = capture();
    let code: number;

    try {
      code = await main(["analyze", root, "--as", "solution"]);
    } finally {
      vi.restoreAllMocks();
    }

    expect(code).toBe(EXIT.gateFailed); // the eval in website
    const report = (p: string) => readReport(path.join(root, p, ".qualis/report.json")) as AnalysedReport;
    const core = report("packages/core");

    expect(core.project).toEqual({ key: "gitcat-core", name: "@gitcat/core", tags: [] });
    expect(core.measures.overall.coverage.lineCoverage).toBeCloseTo(66.7, 1);
    expect(report("packages/desktop").measures.overall.coverage).toBeNull();
    expect(report("packages/website").qualityGate.status).toBe("failed");
    const index = readIndex(path.join(root, ".qualis/solution.json")) as { name: string; members: Member[] };

    expect(index.name).toBe("gitcat");

    expect(index.members.map((m: { path: string; key: string; report: string }) => [m.path, m.key, m.report])).toEqual([
      ["packages/core", "gitcat-core", "packages/core/.qualis/report.json"],
      ["packages/desktop", "gitcat-desktop", "packages/desktop/.qualis/report.json"],
      ["packages/website", "gitcat-website", "packages/website/.qualis/report.json"],
    ]);

    expect(io.out()).toContain("1 of 3 quality gates failing: @gitcat/website");
    expect(io.out()).toContain("1 of 3 projects with coverage");
    expect(existsSync(path.join(root, ".qualis/report.json"))).toBe(false);
  }, 120_000);

  it("tells the secrets in the files of the root, which no report covers, without their value", async () => {
    const root = monorepo();
    const password = ["Tr0ub4", "dor&3"].join("");

    execFileSync(findExecutable("git") ?? "git", ["init", "-q"], { cwd: root });
    writeFileSync(path.join(root, "compose.yml"), `password: ${password}\n`);
    vi.stubEnv("GITHUB_ACTIONS", "true");
    const io = capture();

    try {
      await main(["analyze", root, "--as", "solution", "--quiet"]);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }

    expect(io.err()).toContain("security: compose.yml:1: Passwords should not be written in versioned files");
    expect(io.err()).toContain("::warning");
    expect(io.err()).not.toContain(password);
  }, 120_000);

  it("follows the saved choice, and --as project overrides it for one run", async () => {
    const root = monorepo({ solution: { name: "Gitcat", projects: ["packages/core", "packages/desktop"] } });

    capture();

    try {
      expect(await main(["analyze", root, "-q"])).toBe(EXIT.ok);
      expect(readIndex(path.join(root, ".qualis/solution.json")).members).toHaveLength(2);
      expect(existsSync(path.join(root, "packages/website/.qualis"))).toBe(false);
      expect(await main(["analyze", root, "-q", "--as", "project"])).toBe(EXIT.gateFailed);
      expect(existsSync(path.join(root, ".qualis/report.json"))).toBe(true);
      expect(await main(["analyze", root, "-q", "--as", "nonsense"])).toBe(EXIT.error);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});

describe("the project/solution question", () => {
  it("offers the three choices and returns the answer", async () => {
    const root = monorepo();
    const detection = await detectProjects(root);
    const one = prompt(["4", "1", "n"]);

    expect(await askLayout(detection, one)).toEqual({ choice: { as: "project" }, save: false });
    expect(one.text).toContain("This folder contains 3 projects:");
    expect(one.text).toMatch(/packages\/core\s+package\.json\s+@gitcat\/core/);

    expect(await askLayout(detection, prompt(["2", "", ""]))).toEqual({
      choice: { as: "solution", name: "gitcat", projects: ["packages/*"] },
      save: true,
    });

    expect(await askLayout(detection, prompt(["3", "9", "1,3", "Gitcat", "y"]))).toEqual({
      choice: { as: "solution", name: "Gitcat", projects: ["packages/core", "packages/website"] },
      save: true,
    });
  });

  it("refuses a range of projects beyond the list without expanding it", async () => {
    const detection = await detectProjects(monorepo());
    const started = Date.now();

    expect(await askLayout(detection, prompt(["3", "1-4294967296", "3-1", "2-3", "Gitcat", "n"]))).toEqual({
      choice: { as: "solution", name: "Gitcat", projects: ["packages/desktop", "packages/website"] },
      save: false,
    });

    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("saves the answer in the root configuration", () => {
    const root = monorepo();
    const file = saveChoice(root, path.join(root, "qualis.config.json"), {
      as: "solution",
      name: "Gitcat",
      projects: ["packages/*"],
    });
    const saved = readConfig(file);

    expect(Object.keys(saved)[0]).toBe("solution");
    expect(saved.solution).toEqual({ name: "Gitcat", projects: ["packages/*"] });
    expect(saved.coverage).toEqual({ reports: ["coverage/lcov.info"] });
    saveChoice(root, file, { as: "project" });
    const again = readConfig(file);

    expect(again.layout).toBe("project");
    expect(again.solution).toBeUndefined();
  });

  it("qualis init writes the choice given on the command line, or explains it without a terminal", async () => {
    const root = monorepo();

    rmSync(path.join(root, "qualis.config.json"));
    const io = capture();

    try {
      expect(await main(["init", root])).toBe(EXIT.ok);
      expect(io.err()).toContain("This folder contains several projects");
      rmSync(path.join(root, "qualis.config.json"));
      expect(await main(["init", root, "--projects", "packages/core,packages/desktop"])).toBe(EXIT.ok);
    } finally {
      vi.restoreAllMocks();
    }

    const config = readConfig(path.join(root, "qualis.config.json"));

    expect(config.solution).toEqual({ name: "gitcat", projects: ["packages/core", "packages/desktop"] });
  });
});

describe("qualis validate and result on a solution root", () => {
  it("read solution.json and every project's report", async () => {
    const root = monorepo({ solution: { projects: ["packages/core", "packages/website"] } });

    capture();

    try {
      expect(await main(["analyze", root, "-q"])).toBe(EXIT.gateFailed);
    } finally {
      vi.restoreAllMocks();
    }

    let io = capture();

    try {
      expect(await main(["validate", root])).toBe(EXIT.ok);
      expect(io.out()).toContain('valid solution index "gitcat" (2 projects)');
      expect(io.out()).toMatch(/packages\/core\/\.qualis\/report\.json: valid Qualis report/);
      expect(await main(["result", root])).toBe(EXIT.gateFailed);
      expect(io.out()).toContain("1 of 2 quality gates failing: @gitcat/website");
      expect(await main(["result", root, "--no-fail", "--issues"])).toBe(EXIT.ok);
      expect(io.out()).toMatch(/packages\/website\/src\/run\.js:1:/);
    } finally {
      vi.restoreAllMocks();
    }

    io = capture();

    try {
      expect(await main(["result", root, "--json"])).toBe(EXIT.gateFailed);
      const json = JSON.parse(io.out()) as { solution: { name: string }; members: { project: { key: string } }[] };

      expect(json.solution.name).toBe("gitcat");

      expect(json.members.map((m: { project: { key: string } }) => m.project.key)).toEqual([
        "gitcat-core",
        "gitcat-website",
      ]);

      rmSync(path.join(root, "packages/core/.qualis"), { recursive: true });
      expect(await main(["validate", root])).toBe(EXIT.error);
      expect(await main(["result", root])).toBe(EXIT.error);
      expect(await main(["validate", path.join(root, "packages/website")])).toBe(EXIT.ok);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});

describe("text and paths from the analysed folder", () => {
  it("never reads a member report outside the solution folder", async () => {
    const root = monorepo({ solution: { projects: ["packages/core", "packages/website"] } });

    capture();

    try {
      await main(["analyze", root, "-q"]);
    } finally {
      vi.restoreAllMocks();
    }

    const outside = mkdtempSync(path.join(tmpdir(), "qualis-outside-"));

    roots.push(outside);
    writeFileSync(path.join(outside, "secret.json"), "not a report, private content");
    const indexFile = path.join(root, ".qualis/solution.json");
    const index = JSON.parse(readFileSync(indexFile, "utf8")) as WrittenIndex;

    index.members[0].report = path.relative(root, path.join(outside, "secret.json"));
    writeFileSync(indexFile, JSON.stringify(index));
    const io = capture();

    try {
      expect(await main(["validate", root])).toBe(EXIT.error);
      expect(io.err()).toContain("the report is outside the solution folder: not read");
      expect(io.err()).not.toContain("private content");
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);

  it("shows the control characters of a project name as escapes", async () => {
    const root = monorepo();

    writeFileSync(
      path.join(root, "packages/desktop/package.json"),
      JSON.stringify({ name: "@gitcat/desktop\u001b[2J\u001b[1;1H" }),
    );

    const asked = prompt(["1", "n"]);

    await askLayout(await detectProjects(root), asked);
    expect(asked.text).toContain("@gitcat/desktop\\x1b[2J\\x1b[1;1H");
    expect(asked.text).not.toContain("\u001b[2J");
  });
});

describe("qualis analyze options", () => {
  it("refuses a wrong --format or --history before analysing", async () => {
    const root = monorepo({ layout: "project" });
    const io = capture();

    try {
      expect(await main(["analyze", root, "-q", "--format", "xml"])).toBe(EXIT.error);
      expect(io.err()).toContain('Unknown format "xml"');
      expect(await main(["analyze", root, "-q", "--history=-1"])).toBe(EXIT.error);
      expect(io.err()).toContain("--history must be a non-negative integer");
      expect(existsSync(path.join(root, ".qualis"))).toBe(false);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});
