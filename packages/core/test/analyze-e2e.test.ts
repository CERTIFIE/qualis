import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PHASE_NAMES, type Report } from "@qualis/schema";
import { Analyzer, SarifExport, SchemaValidator, ReportWriter } from "../src/index.js";
import { here, CLI_DIR, git, write, shared } from "./analyze-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const writeReport = ReportWriter.write.bind(ReportWriter);
const toSarif = SarifExport.of.bind(SarifExport);
const validate = SchemaValidator.validate.bind(SchemaValidator);

let root: string;
let report: Report;

beforeAll(async () => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-e2e-"));
  git(root, "init", "-q", "-b", "main");

  write(
    root,
    "src/math.ts",
    `export function sum(values: number[], weights: number[], offsets: number[]): number {\n  let total = 0;\n${shared}\n  return total;\n}\n`,
  );

  write(root, "src/Service.cs", "namespace Demo;\npublic class Service\n{\n    public int Twice(int x) => x * 2;\n}\n");

  write(root, "config/app.ini", "name = demo\n");
  write(root, "node_modules/ignored/index.js", "eval('x');\n");
  write(root, ".gitignore", "node_modules/\n.qualis/\n");
  git(root, "add", ".");
  git(root, "commit", "-q", "-m", "base");
  git(root, "checkout", "-q", "-b", "feature");

  // New code: a vulnerability, a copy of an existing block, an empty INI key.
  write(
    root,
    "src/copy.ts",
    `export function sum2(values: number[], weights: number[], offsets: number[]): number {\n  let total = 0;\n${shared}\n  return total;\n}\n`,
  );

  write(root, "src/run.ts", "export function run(code: string) {\n  return eval(code);\n}\n");
  write(root, "config/app.ini", "name = demo\ntimeout =\n");
  write(root, "coverage/lcov.info", "SF:src/run.ts\nDA:1,1\nDA:2,0\nend_of_record\n");

  write(
    root,
    "reports/junit.xml",
    '<testsuite name="unit"><testcase name="a" time="0.1"/><testcase name="b"><failure message="nope"/></testcase></testsuite>',
  );

  write(
    root,
    "qualis.config.json",
    JSON.stringify({
      project: { key: "demo", name: "Demo" },
      plugins: [
        "@qualis/plugin-typescript",
        "@qualis/plugin-csharp",
        { command: process.execPath, args: [path.join(here, "fixtures/stdio-plugin.mjs")] },
      ],
      coverage: { reports: ["coverage/lcov.info"] },
      tests: { reports: ["reports/*.xml"] },
      duplication: { minTokens: 60, minLines: 10 },
      newCode: { reference: "main" },
    }),
  );

  report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], strictPlugins: true, trustProject: true });
}, 120_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("analyze (end to end) (1 of 3)", () => {
  it("produces a report valid against the published schema", () => {
    const result = validate("report", report);

    expect(result.errors).toEqual([]);
    expect(report.diagnostics.filter((d) => d.level === "error")).toEqual([]);
  });

  it("loads module and process plugins and skips ignored files", () => {
    expect(report.tool.plugins.map((p) => `${p.id}:${p.transport}`)).toEqual([
      "typescript:module",
      "csharp:module",
      "ini:process",
    ]);

    expect(report.files.map((f) => f.path)).toEqual(
      ["config/app.ini", "src/copy.ts", "src/math.ts", "src/run.ts", "src/Service.cs"].sort(),
    );
  });

  it("marks issues on new code and computes new-code measures", () => {
    const evalIssue = report.issues.find((i) => i.ruleId === "typescript:no-eval")!;

    expect(evalIssue).toMatchObject({
      path: "src/run.ts",
      type: "vulnerability",
      characteristic: "security",
      severity: "critical",
      isNew: true,
    });

    const ini = report.issues.find((i) => i.ruleId === "ini:empty-value")!;

    expect(ini).toMatchObject({ path: "config/app.ini", isNew: true, range: { startLine: 2 } });
    expect(report.analysis.newCode?.reference).toBe("main");
    expect(report.files.find((f) => f.path === "config/app.ini")!.newLines).toEqual([2]);
    expect(report.measures.newCode!.ratings.security).toBe("D");
  });

  it("detects duplications between files", () => {
    expect(report.duplications).toHaveLength(1);
    expect(report.duplications[0].occurrences.map((o) => o.path).sort()).toEqual(["src/copy.ts", "src/math.ts"]);
    expect(report.measures.overall.duplication.duplicatedBlocks).toBe(2);
    expect(report.measures.newCode!.duplicatedLines).toBeGreaterThan(0);
  });

  it("imports coverage and test results", () => {
    // run.ts is in the report (2 lines); math.ts and copy.ts (16 lines with a statement each) are not,
    // so they count as not covered. C# and INI files are not measured: no report covers them.
    expect(report.measures.overall.coverage).toMatchObject({ linesToCover: 34, coveredLines: 1 });

    expect(report.files.find((f) => f.path === "src/run.ts")!.coverage).toEqual({
      coveredLines: [1],
      uncoveredLines: [2],
      partialLines: [],
    });

    expect(report.files.find((f) => f.path === "src/math.ts")!.coverage).toMatchObject({
      notInReports: true,
      coveredLines: [],
    });

    expect(report.files.find((f) => f.path === "src/Service.cs")!.coverage).toBeUndefined();
    expect(report.measures.overall.tests).toMatchObject({ total: 2, passed: 1, failed: 1 });
  });
});

describe("analyze (end to end) (2 of 3)", () => {
  it("can ignore files missing from the reports or exclude files from coverage", async () => {
    const base = JSON.parse(readFileSync(path.join(root, "qualis.config.json"), "utf8")) as Record<string, unknown>;
    const write = (name: string, coverage: object) => {
      writeFileSync(
        path.join(root, name),
        JSON.stringify({ ...base, coverage: { reports: ["coverage/lcov.info"], ...coverage } }),
      );

      return path.join(root, name);
    };
    const ignored = await analyze({
      baseDir: root,
      configFile: write("ignore.json", { missingFiles: "ignore" }),
      resolvePluginsFrom: [CLI_DIR],
      trustProject: true,
    });

    expect(ignored.measures.overall.coverage).toMatchObject({ linesToCover: 2, coveredLines: 1, lineCoverage: 50 });
    const excluded = await analyze({
      baseDir: root,
      configFile: write("exclude.json", { exclude: ["src/copy.ts"] }),
      resolvePluginsFrom: [CLI_DIR],
      trustProject: true,
    });

    expect(excluded.measures.overall.coverage).toMatchObject({ linesToCover: 18, coveredLines: 1 });
    expect(excluded.files.find((f) => f.path === "src/copy.ts")!.coverage).toBeUndefined();
  }, 120_000);

  it("computes function statistics and hotspots", () => {
    const stats = report.measures.overall.functionStats;

    expect(stats.count).toBe(4);
    expect(stats.averageMaintainabilityIndex).not.toBeNull();
    expect(report.measures.overall.hotspots.complexity[0]).toMatchObject({ value: 1 });
  });

  it("evaluates the default quality gate", () => {
    expect(report.qualityGate.status).toBe("failed");
    const failed = report.qualityGate.conditions
      .filter((c) => c.status === "failed")
      .map((c) => `${c.scope}:${c.metric}`);

    expect(failed).toEqual(
      expect.arrayContaining(["new:issues", "new:coverage", "new:duplicatedLinesDensity", "overall:testFailures"]),
    );
  });

  it("produces stable issue fingerprints", async () => {
    const again = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], trustProject: true });

    expect(again.issues.map((i) => i.id)).toEqual(report.issues.map((i) => i.id));
  }, 60_000);

  it("writes JSON and SARIF output", async () => {
    const out = path.join(root, ".qualis");
    const written = await writeReport(report, out, ["json", "sarif"]);

    expect(written.map((w) => path.basename(w))).toEqual(["report.json", "report.sarif"]);
    const sarif = JSON.parse(readFileSync(path.join(out, "report.sarif"), "utf8")) as ReturnType<typeof toSarif> & {
      runs: { results: unknown[] }[];
    };

    expect(sarif.runs[0].results).toHaveLength(report.issues.length);
    expect(readdirSync(out).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });
});

describe("analyze (end to end) (3 of 3)", () => {
  it("gives GitHub code scanning what it needs in SARIF: base ids, repository paths, security severity", () => {
    type Sarif = {
      runs: {
        originalUriBaseIds: Record<string, unknown>;
        tool: { driver: { rules: { id: string; properties: { tags: string[]; "security-severity"?: string } }[] } };
        results: {
          ruleId: string;
          locations: { physicalLocation: { artifactLocation: { uri: string; uriBaseId: string } } }[];
        }[];
      }[];
    };
    const sarif = toSarif(report) as Sarif;
    const run = sarif.runs[0];

    expect(Object.keys(run.originalUriBaseIds)).toEqual(["%SRCROOT%"]);
    const evalRule = run.tool.driver.rules.find((r) => r.id === "typescript:no-eval")!;

    expect(evalRule.properties["security-severity"]).toBe("9.0");
    expect(evalRule.properties.tags).toContain("security");
    const notSecurity = run.tool.driver.rules.filter((r) => !r.properties.tags.includes("security"));

    expect(notSecurity.map((r) => r.properties["security-severity"]).filter((s) => s !== undefined)).toEqual([]);

    expect(report.analysis.vcs?.projectPath).toBe("");

    expect(report.analysis.parameters).toEqual({
      ratings: { developmentCostMinutesPerLine: 30, maintainabilityThresholds: [5, 10, 20, 50] },
      duplication: { enabled: true, minTokens: 60, minLines: 10 },
      coverage: { missingFiles: "uncovered" },
      dependencies: {
        sources: ["osv", "github", "nvd"],
        offline: false,
        privatePackages: "skip",
        skipPaths: expect.arrayContaining(["**/fixtures/**"]) as string[],
        ignored: [],
      },
    });

    // Every phase is timed, in the order it ran.
    expect(report.analysis.phases?.map((p) => p.name)).toEqual([...PHASE_NAMES]);
    expect(report.analysis.phases?.every((p) => p.durationMs >= 0)).toBe(true);

    expect(
      run.results.find((r) => r.ruleId === "typescript:no-eval")!.locations[0].physicalLocation.artifactLocation,
    ).toEqual({ uri: "src/run.ts", uriBaseId: "%SRCROOT%" });

    // A project in a subfolder of the repository: paths from the repository root.
    const nested = toSarif({
      ...report,
      analysis: { ...report.analysis, vcs: { ...report.analysis.vcs!, projectPath: "apps/web" } },
    }) as Sarif;

    expect(nested.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toMatch(
      /^apps\/web\/(src|config)\//,
    );
  });
});
