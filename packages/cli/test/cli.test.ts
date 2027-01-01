import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Report } from "@qualis/schema";
import { CiEnvironment } from "../src/ci-environment.js";
import { ReportFile } from "../src/report/report-file.js";
import { EXIT, main, readReport } from "./cli-test-kit.js";

const findReport = ReportFile.find.bind(ReportFile);
const isCI = CiEnvironment.detected.bind(CiEnvironment);

const root = mkdtempSync(path.join(tmpdir(), "qualis-cli-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));
writeFileSync(path.join(root, "index.js"), "export const run = (code) => eval(code);\n");

writeFileSync(
  path.join(root, "qualis.config.json"),
  JSON.stringify({
    qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] },
    newCode: { reference: null },
  }),
);

const quiet = () => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
};

describe("qualis CLI", () => {
  it("exits with 1 when the quality gate fails and writes the report", async () => {
    quiet();
    expect(await main(["analyze", root, "-q"])).toBe(EXIT.gateFailed);
    const report = readReport(path.join(root, ".qualis/report.json"));

    expect(report.qualityGate.status).toBe("failed");
    vi.restoreAllMocks();
  }, 60_000);

  it("exits with 0 with --no-fail", async () => {
    quiet();
    expect(await main(["analyze", root, "-q", "--no-fail", "-f", "sarif"])).toBe(EXIT.ok);
    vi.restoreAllMocks();
  }, 60_000);

  it("validates reports", async () => {
    quiet();
    expect(await main(["validate", path.join(root, ".qualis/report.json")])).toBe(EXIT.ok);
    writeFileSync(path.join(root, "bad.json"), JSON.stringify({ schemaVersion: "1.0.0" }));
    expect(await main(["validate", path.join(root, "bad.json")])).toBe(EXIT.error);
    vi.restoreAllMocks();
  });

  it("validates the report of a folder or of the current folder", async () => {
    quiet();
    const cwd = process.cwd();

    try {
      // .qualis/report.json written by analyze
      expect(findReport(root)).toBe(path.join(root, ".qualis/report.json"));
      expect(await main(["validate", root])).toBe(EXIT.ok);
      process.chdir(root);
      expect(await main(["validate"])).toBe(EXIT.ok);
      // report.json in the folder itself wins over .qualis
      const own = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));

      mkdirSync(path.join(own, ".qualis"));
      copyFileSync(path.join(root, ".qualis/report.json"), path.join(own, "report.json"));
      writeFileSync(path.join(own, ".qualis/report.json"), "{}");
      expect(findReport(own)).toBe(path.join(own, "report.json"));
      expect(await main(["validate", own])).toBe(EXIT.ok);
      rmSync(own, { recursive: true, force: true });
    } finally {
      process.chdir(cwd);
      vi.restoreAllMocks();
    }
  });

  it("looks in output.dir of the folder's configuration", async () => {
    quiet();
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));

    try {
      writeFileSync(path.join(dir, "qualis.config.json"), JSON.stringify({ output: { dir: "out/qualis" } }));
      mkdirSync(path.join(dir, "out/qualis"), { recursive: true });
      copyFileSync(path.join(root, ".qualis/report.json"), path.join(dir, "out/qualis/report.json"));
      expect(findReport(dir)).toBe(path.join(dir, "out/qualis/report.json"));
      expect(await main(["validate", dir])).toBe(EXIT.ok);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      vi.restoreAllMocks();
    }
  });

  it("explains when no report is found", async () => {
    quiet();
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));

    try {
      expect(() => findReport(dir)).toThrow(/No report\.json found .*report\.json.*\.qualis/);
      expect(() => findReport(path.join(dir, "missing.json"))).toThrow(/No such file or folder/);
      expect(await main(["validate", dir])).toBe(EXIT.error);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      vi.restoreAllMocks();
    }
  });

  it("prints the result of the latest analysis", async () => {
    const out: string[] = [];

    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const cwd = process.cwd();

    try {
      expect(await main(["result", root])).toBe(EXIT.gateFailed);
      expect(out.join("")).toMatch(/Quality gate "[^"]+": .*FAILED/);
      expect(out.join("")).toContain("report.json");
      expect(await main(["result", root, "--no-fail"])).toBe(EXIT.ok);
      out.length = 0;
      process.chdir(root);
      expect(await main(["result", "--json", "--no-fail"])).toBe(EXIT.ok);
      const json = JSON.parse(out.join("")) as Report & { report: string };

      expect(json.qualityGate.status).toBe("failed");
      expect(json.report).toBe(path.join(".qualis", "report.json"));
      const empty = mkdtempSync(path.join(tmpdir(), "qualis-result-"));

      expect(await main(["result", empty])).toBe(EXIT.error);
      rmSync(empty, { recursive: true, force: true });
    } finally {
      process.chdir(cwd);
      vi.restoreAllMocks();
    }
  });

  it("exits with 2 on errors", async () => {
    quiet();
    expect(await main(["unknown"])).toBe(EXIT.error);
    expect(await main(["analyze", root, "--config", "missing.json"])).toBe(EXIT.error);
    vi.restoreAllMocks();
  });
});

describe("qualis analyze history", () => {
  it("keeps previous analyses in .qualis/history, pruned to --history", async () => {
    quiet();

    try {
      for (let i = 0; i < 3; i++) {
        expect(await main(["analyze", root, "-q", "--no-fail", "--history", "2"])).toBe(EXIT.ok);
      }

      const files = readdirSync(path.join(root, ".qualis/history"));

      expect(files).toHaveLength(2);

      for (const f of files) {
        expect(f).toMatch(/^\d{8}T\d{6}(\d{3})?Z\.json$/);
      }

      const latest = readReport(path.join(root, ".qualis/report.json")) as Report & {
        files: [Report["files"][number]];
      };

      expect(latest.files[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});

describe("qualis analyze tests.run", () => {
  it("runs the test commands, streams their output to stderr and can skip them", async () => {
    const out: string[] = [];
    const err: string[] = [];

    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (err.push(String(chunk)), true));

    try {
      const command = `${JSON.stringify(process.execPath)} -e "console.log('tests ran here')"`;

      expect(await main(["analyze", root, "--no-fail", "--run-tests", command])).toBe(EXIT.ok);
      expect(err.join("")).toContain(`$ ${command}`);
      expect(err.join("")).toContain("tests ran here");
      // The report may quote the command (why no test report was found), but not its output.
      expect(out.join("")).not.toMatch(/^tests ran here$/m);
      err.length = 0;
      expect(await main(["analyze", root, "--no-fail", "--run-tests", command, "--no-run-tests"])).toBe(EXIT.ok);
      expect(err.join("")).not.toContain("tests ran here");
    } finally {
      vi.restoreAllMocks();
    }
  }, 60_000);
});

describe("output folder of an untrusted project", () => {
  it("refuses an output.dir of the configuration that leads outside the project", async () => {
    const base = mkdtempSync(path.join(tmpdir(), "qualis-out-"));

    try {
      const victim = path.join(base, "victim");
      const project = path.join(base, "project");

      mkdirSync(victim);
      mkdirSync(project);
      writeFileSync(path.join(project, "a.ts"), "export const a = 1;\n");

      writeFileSync(
        path.join(project, "qualis.config.json"),
        JSON.stringify({
          newCode: { reference: null },
          dependencies: { enabled: false },
          output: { dir: "../victim/.qualis" },
        }),
      );

      quiet();
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.error);
      expect(existsSync(path.join(victim, ".qualis"))).toBe(false);

      // --output is the caller's own choice.
      expect(await main(["analyze", project, "-q", "--no-strict", "--output", path.join(victim, "chosen")])).toBe(
        EXIT.ok,
      );

      expect(existsSync(path.join(victim, "chosen/report.json"))).toBe(true);
    } finally {
      vi.restoreAllMocks();
      rmSync(base, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(process.platform === "win32")(
    "refuses a committed .qualis link that leads outside the project",
    async () => {
      const base = mkdtempSync(path.join(tmpdir(), "qualis-out-"));

      try {
        const victim = path.join(base, "victim");
        const project = path.join(base, "project");

        mkdirSync(victim);
        mkdirSync(project);
        writeFileSync(path.join(project, "a.ts"), "export const a = 1;\n");

        writeFileSync(
          path.join(project, "qualis.config.json"),
          JSON.stringify({ newCode: { reference: null }, dependencies: { enabled: false } }),
        );

        symlinkSync(victim, path.join(project, ".qualis"));
        quiet();
        expect(await main(["analyze", project, "-q"])).toBe(EXIT.error);
        expect(existsSync(path.join(victim, "report.json"))).toBe(false);
      } finally {
        vi.restoreAllMocks();
        rmSync(base, { recursive: true, force: true });
      }
    },
    60_000,
  );
});

describe("quality gate in CI", () => {
  it("only warns when tests or coverage are missing, and fails on other conditions without data", async () => {
    const project = mkdtempSync(path.join(tmpdir(), "qualis-ci-"));
    const saved = process.env["CI"];

    try {
      writeFileSync(path.join(project, "a.ts"), "export const a = 1;\n");
      // No reports, and no git to know the new code: no data.
      const tests = [
        { metric: "testFailures", operator: "gt", threshold: 0 },
        { metric: "coverage", operator: "lt", threshold: 80 },
      ];
      const newBugs = { metric: "bugs", scope: "new", operator: "gt", threshold: 0 };
      const configure = (qualityGate: object) => {
        writeFileSync(
          path.join(project, "qualis.config.json"),
          JSON.stringify({ dependencies: { enabled: false }, qualityGate }),
        );
      };

      const errors: string[] = [];

      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (errors.push(String(chunk)), true));
      process.env["CI"] = "true";
      expect(isCI({ CI: "true" })).toBe(true);
      expect(isCI({ CI: "false" })).toBe(false);

      configure({ conditions: tests });
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.ok);
      // -q still says what was not checked.
      expect(errors.join("")).toContain("testFailures (overall) not evaluated: no test report");
      expect(errors.join("")).toContain("coverage (overall) not evaluated: no coverage report");
      expect(await main(["analyze", project, "-q", "--strict"])).toBe(EXIT.gateFailed);
      configure({ conditions: tests, onNoData: "fail" });
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.gateFailed);

      configure({ conditions: [...tests, newBugs] });
      errors.length = 0;
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.gateFailed);
      expect(errors.join("")).toContain("bugs (new code) fails the gate: the project is not in a git work tree");
      expect(errors.join("")).toContain("testFailures (overall) not evaluated");
      expect(await main(["analyze", project, "-q", "--no-strict"])).toBe(EXIT.ok);
      configure({ conditions: [...tests, newBugs], onNoData: "warn" });
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.ok);
      configure({ conditions: [...tests, newBugs] });
      delete process.env["CI"];
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.ok);
    } finally {
      if (saved === undefined) {
        delete process.env["CI"];
      } else {
        process.env["CI"] = saved;
      }

      vi.restoreAllMocks();
      rmSync(project, { recursive: true, force: true });
    }
  }, 60_000);
});
