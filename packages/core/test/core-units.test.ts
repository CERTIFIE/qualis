import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { GateMetric, NewCodeMeasures, OverallMeasures, Report } from "@qualis/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigDefaults } from "../src/config/config-defaults.js";
import { ExternalReports } from "../src/external/external-reports.js";
import { GateValues } from "../src/gate/gate-values.js";
import { ReportWriter } from "../src/report-writer.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-core-units-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const common = {
  issues: {
    total: 9,
    blocker: 1,
    critical: 2,
    major: 3,
    minor: 0,
    info: 0,
    bugs: 4,
    vulnerabilities: 5,
    securityHotspots: 6,
    codeSmells: 7,
  },
  ratings: { reliability: "B", security: "C", maintainability: "D" },
  technicalDebtMinutes: 42,
  debtRatio: 1.5,
  coverage: { coverage: 80, lineCoverage: 81, branchCoverage: 70 },
} as const;

describe("GateValues", () => {
  const overall = {
    ...common,
    duplication: { duplicatedLinesDensity: 3.5 },
    tests: { failed: 1, errors: 2, successDensity: 90 },
    failedFiles: 0,
    uncheckedDependencies: 4,
  } as OverallMeasures;
  const expected: Array<[GateMetric, number | string | null]> = [
    ["reliabilityRating", "B"],
    ["securityRating", "C"],
    ["maintainabilityRating", "D"],
    ["issues", 9],
    ["blockerIssues", 1],
    ["criticalIssues", 2],
    ["majorIssues", 3],
    ["bugs", 4],
    ["vulnerabilities", 5],
    ["securityHotspots", 6],
    ["codeSmells", 7],
    ["technicalDebtMinutes", 42],
    ["debtRatio", 1.5],
    ["coverage", 80],
    ["lineCoverage", 81],
    ["branchCoverage", 70],
    ["duplicatedLinesDensity", 3.5],
    ["testFailures", 3],
    ["testSuccessDensity", 90],
    ["failedFiles", 0],
    ["uncheckedDependencies", 4],
  ];

  it.each(expected)("reads %s overall", (metric, value) => {
    expect(GateValues.overall(metric, overall)).toBe(value);
  });

  it("has no value without the data", () => {
    const bare = { ...overall, coverage: null, tests: null, failedFiles: undefined, uncheckedDependencies: undefined };

    expect(GateValues.overall("coverage", bare as OverallMeasures)).toBeNull();
    expect(GateValues.overall("testFailures", bare as OverallMeasures)).toBeNull();
    expect(GateValues.overall("testSuccessDensity", bare as OverallMeasures)).toBeNull();
    expect(GateValues.overall("failedFiles", bare as OverallMeasures)).toBe(0);
    expect(GateValues.overall("uncheckedDependencies", bare as OverallMeasures)).toBeNull();
  });

  it("reads the new-code values, without duplication on no new line", () => {
    const newCode = { ...common, ncloc: 10, duplicatedLinesDensity: 2 } as NewCodeMeasures;

    expect(GateValues.newCode("bugs", newCode)).toBe(4);
    expect(GateValues.newCode("duplicatedLinesDensity", newCode)).toBe(2);
    expect(GateValues.newCode("duplicatedLinesDensity", { ...newCode, ncloc: 0 })).toBeNull();
    expect(GateValues.newCode("testFailures", newCode)).toBeNull();
  });
});

describe("ConfigDefaults.projectBuilds", () => {
  it("names the plugins that would build the project, with its build files", () => {
    writeFileSync(path.join(root, "a.csproj"), "<Project />");
    writeFileSync(path.join(root, "b.sln"), "");

    expect(ConfigDefaults.projectBuilds({ baseDir: root, plugins: ["@qualis/plugin-roslyn"] })).toEqual([
      "@qualis/plugin-roslyn: dotnet restore and MSBuild load the projects, running their build files (a.csproj and 1 more)",
    ]);

    expect(ConfigDefaults.projectBuilds({ baseDir: root, plugins: [] })).toEqual([]);
  });
});

describe("ReportWriter", () => {
  const report = (finishedAt: string) =>
    ({
      tool: { version: "1.0.0" },
      project: { key: "p" },
      analysis: { id: "a", finishedAt, vcs: null },
      rules: [],
      issues: [],
    }) as Report;

  it("keeps the newest analyses in history and writes SARIF", async () => {
    const out = path.join(root, ".qualis");

    for (const second of ["01", "02", "03"]) {
      await ReportWriter.write(report(`2026-01-01T00:00:${second}.000Z`), out, ["json", "sarif"], 2);
    }

    expect(readdirSync(path.join(out, "history")).sort()).toEqual([
      "20260101T000002000Z.json",
      "20260101T000003000Z.json",
    ]);

    expect(readdirSync(out).sort()).toEqual(["history", "report.json", "report.sarif"]);
  });

  it("refuses a history folder that leads outside the project", async () => {
    const outside = mkdtempSync(path.join(tmpdir(), "qualis-outside-"));

    try {
      mkdirSync(path.join(root, ".qualis"));
      symlinkSync(outside, path.join(root, ".qualis", "history"));

      await expect(
        ReportWriter.write(report("2026-01-01T00:00:01.000Z"), path.join(root, ".qualis"), ["json"], 1, {
          confineTo: root,
        }),
      ).rejects.toThrow("The history folder");
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe("ExternalReports", () => {
  it("warns about a report that is not JSON, or of no known format", async () => {
    writeFileSync(path.join(root, "bad.json"), "{ nope");
    writeFileSync(path.join(root, "other.json"), JSON.stringify({ hello: 1 }));

    const read = await ExternalReports.read([path.join(root, "bad.json"), path.join(root, "other.json")], root);

    expect(read.warnings).toHaveLength(2);
    expect(read.warnings[0]).toMatch(/^bad\.json: not a JSON report/);
    expect(read.warnings[1]).toBe("other.json: neither a SARIF nor an ESLint JSON report");
  });
});
