import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { detectProjects } from "@qualis/core";
import { EXIT, main } from "../src/cli.js";
import { askLayout, saveChoice, type Prompt } from "../src/solution.js";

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
    write(`packages/${name}/src/index.ts`, "export function f(a: number): number {\n  if (a > 1) return a;\n  return 0;\n}\n");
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
    ask: async (q: string) => {
      p.text += q;

      return answers.shift() ?? "";
    },
    write: (t: string) => void (p.text += t),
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
    const report = (p: string) => JSON.parse(readFileSync(path.join(root, p, ".qualis/report.json"), "utf8"));
    const core = report("packages/core");

    expect(core.project).toEqual({ key: "gitcat-core", name: "@gitcat/core" });
    expect(core.measures.overall.coverage.lineCoverage).toBeCloseTo(66.7, 1);
    expect(report("packages/desktop").measures.overall.coverage).toBeNull();
    expect(report("packages/website").qualityGate.status).toBe("failed");
    const index = JSON.parse(readFileSync(path.join(root, ".qualis/solution.json"), "utf8"));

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

  it("follows the saved choice, and --as project overrides it for one run", async () => {
    const root = monorepo({ solution: { name: "Gitcat", projects: ["packages/core", "packages/desktop"] } });

    capture();

    try {
      expect(await main(["analyze", root, "-q"])).toBe(EXIT.ok);
      expect(JSON.parse(readFileSync(path.join(root, ".qualis/solution.json"), "utf8")).members).toHaveLength(2);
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
    expect(await askLayout(detection, prompt(["2", "", ""]))).toEqual({ choice: { as: "solution", name: "gitcat", projects: ["packages/*"] }, save: true });
    expect(await askLayout(detection, prompt(["3", "9", "1,3", "Gitcat", "y"]))).toEqual({
      choice: { as: "solution", name: "Gitcat", projects: ["packages/core", "packages/website"] },
      save: true,
    });
  });

  it("saves the answer in the root configuration", () => {
    const root = monorepo();
    const file = saveChoice(root, path.join(root, "qualis.config.json"), { as: "solution", name: "Gitcat", projects: ["packages/*"] });
    const saved = JSON.parse(readFileSync(file, "utf8"));

    expect(Object.keys(saved)[0]).toBe("solution");
    expect(saved.solution).toEqual({ name: "Gitcat", projects: ["packages/*"] });
    expect(saved.coverage).toEqual({ reports: ["coverage/lcov.info"] });
    saveChoice(root, file, { as: "project" });
    const again = JSON.parse(readFileSync(file, "utf8"));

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

    const config = JSON.parse(readFileSync(path.join(root, "qualis.config.json"), "utf8"));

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
      const json = JSON.parse(io.out());

      expect(json.solution.name).toBe("gitcat");
      expect(json.members.map((m: { project: { key: string } }) => m.project.key)).toEqual(["gitcat-core", "gitcat-website"]);
      rmSync(path.join(root, "packages/core/.qualis"), { recursive: true });
      expect(await main(["validate", root])).toBe(EXIT.error);
      expect(await main(["result", root])).toBe(EXIT.error);
      expect(await main(["validate", path.join(root, "packages/website")])).toBe(EXIT.ok);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});
