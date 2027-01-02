import { afterAll, describe, expect, it } from "vitest";
import type { Diagnostic, Report } from "@qualis/schema";
import { removeTempDirs, run, tempDir, write } from "./cli-test-kit.js";
import { condition, coverage, report } from "./report-kit.js";

afterAll(removeTempDirs);

/** The summary of a report as `qualis result` prints it, after the line with the date of the analysis. */
async function summaryOf(change: (r: Report) => void): Promise<string> {
  const dir = tempDir();
  const data = report();

  change(data);
  write(dir, "report.json", data);
  const { out } = await run(["result", "--no-fail"], dir);

  return out.slice(out.indexOf("\n", 1) + 1);
}

const lineOf = (text: string, start: string) => text.split("\n").find((l) => l.trimStart().startsWith(start));

describe("the summary of a report", () => {
  it("says under the name what the project is made of", async () => {
    const made = (tags: Report["project"]["tags"]) =>
      summaryOf((r) => {
        r.project = { ...r.project, ...(tags && { tags }) };
      });

    expect(lineOf(await made(["database", "backend"]), "Made of")).toBe("  Made of: backend, database");
    expect(await made([])).not.toContain("Made of");
  });

  it("shows every section of a report without data", async () => {
    expect(await summaryOf(() => undefined)).toBe(
      [
        "",
        "Shop  2 files, 80 lines of code, 1000 ms",
        "",
        'Quality gate "Gate": PASSED',
        "",
        "Overall code",
        "  Security        A  0 vulnerabilities",
        "  Reliability     A  0 bugs",
        "  Maintainability A  0 code smells, debt 0min (0%)",
        "  Coverage        –  no coverage report",
        "  Duplications     0.0%  0 blocks, 0 lines",
        "  Tests           no data",
        "",
        "Complexity",
        "  Cyclomatic      12 total, 3 avg/function, max 6",
        "  Cognitive       9 total, 2.3 avg/function, max 5",
        "  Functions       4  low 3 · moderate 1 · high 0 · very high 0",
        "",
        "Report: report.json",
        "",
      ].join("\n"),
    );
  });

  it("shows the test code, hotspots, unchecked dependencies, coverage and tests", async () => {
    const text = await summaryOf((r) => {
      const m = r.measures.overall;

      m.testCode = { files: 3, lines: 50, ncloc: 40 };
      m.uncheckedDependencies = 2;
      m.issues.securityHotspots = 4;
      m.coverage = coverage(50);
      m.tests = { total: 10, passed: 6, failed: 1, errors: 1, skipped: 2, durationMs: 5, successDensity: 75 };
    });

    expect(text).toContain("80 lines of code (+ 3 test files, 40 lines), 1000 ms");

    expect(lineOf(text, "Security")).toBe(
      "  Security        A (2 dependencies not checked: the rating covers what was checked)  0 vulnerabilities, 4 security hotspots to review",
    );

    expect(lineOf(text, "Coverage")).toBe("  Coverage        50.0%  lines 50.0%, branches –");
    expect(lineOf(text, "Tests")).toBe("  Tests           6/8 passed, 2 failing, 2 skipped");
  });

  it.each([
    [59, "59min"],
    [60, "1.0h"],
    [479, "8.0h"],
    [480, "1.0d"],
  ])("shows a debt of %i minutes as %s", async (minutes, shown) => {
    const text = await summaryOf((r) => (r.measures.overall.technicalDebtMinutes = minutes));

    expect(lineOf(text, "Maintainability")).toBe(`  Maintainability A  0 code smells, debt ${shown} (0%)`);
  });

  it("shows the complex functions, five at most, and the maintainability index", async () => {
    const text = await summaryOf((r) => {
      const m = r.measures.overall;

      m.functionStats.averageMaintainabilityIndex = 71.5;
      m.functionStats.minMaintainabilityIndex = 40;

      m.hotspots.complexity = Array.from({ length: 6 }, (_, i) => ({
        path: "src/a.ts",
        name: `f${i}`,
        startLine: i + 1,
        value: 20 - i,
      }));
    });

    expect(text).toContain("  Maint. index    71.5 avg, min 40\n  Most complex functions:\n     20  f0  src/a.ts:1\n");
    expect(text).toContain("f4");
    expect(text).not.toContain("f5");
  });

  it("shows the measures of the new code", async () => {
    const text = await summaryOf((r) => {
      const { issues, ratings } = r.measures.overall;

      r.analysis.newCode = { reference: "main", baseRevision: "abc" };

      r.measures.newCode = {
        lines: 12,
        ncloc: 10,
        issues: { ...issues, total: 3 },
        ratings: { ...ratings, security: "B" },
        technicalDebtMinutes: 0,
        debtRatio: 0,
        duplicatedLines: 0,
        duplicatedLinesDensity: 1.25,
        coverage: null,
      };
    });

    expect(text).toContain(
      "\nNew code since main (12 changed lines)\n  Security B  Reliability A  Maintainability A  Coverage –  Duplications 1.3%  Issues 3\n",
    );
  });
});

describe("the conditions of the quality gate", () => {
  it("show their value, scope and threshold", async () => {
    const text = await summaryOf((r) => {
      r.qualityGate.status = "failed";

      r.qualityGate.conditions = [
        condition({ actual: 79.96, status: "failed" }),
        condition({ metric: "securityRating", scope: "new", operator: "gt", threshold: "A", actual: "A" }),
        condition({ actual: null, status: "no-data" }),
      ];
    });

    expect(text).toContain(
      [
        'Quality gate "Gate": FAILED',
        "  ✗ coverage (overall) = 80  fails when < 80",
        "  ✓ securityRating (new code) = A  fails when > A",
        "  – coverage (overall) = no data  fails when < 80",
        "",
      ].join("\n"),
    );
  });

  it("say why data is missing and what the policy makes of it", async () => {
    const text = await summaryOf((r) => {
      r.qualityGate.conditions = [
        condition({ actual: null, status: "failed", onNoData: "fail", reason: "no report" }),
        condition({ actual: 90, status: "failed", onNoData: "fail", reason: "partial" }),
        condition({ actual: null, status: "no-data", onNoData: "warn", reason: "no report" }),
        condition({ actual: 90, onNoData: "warn", reason: "partial" }),
        condition({ actual: null, status: "no-data", onNoData: "ignore", reason: "not needed" }),
      ];
    });
    const reasons = text.split("\n").filter((l) => l.startsWith("      "));

    expect(reasons).toEqual([
      "      no data: no report",
      "      incomplete data: partial",
      "      not evaluated: no report",
      "      incomplete data, not failed: partial",
      "      not needed",
    ]);

    expect(text).toContain(
      '  2 condition(s) not evaluated for lack of data: the gate cannot fail on them. Use --strict or qualityGate.onNoData: "fail" in CI.\n',
    );
  });
});

describe("the dependencies of the summary", () => {
  type Dependencies = NonNullable<Report["dependencies"]>;
  type Source = Dependencies["sources"][number];

  const source = (id: Source["id"], changes: Partial<Source> = {}): Source => ({
    id,
    name: id === "osv" ? "OSV.dev" : id,
    status: "ok",
    checked: 5,
    total: 5,
    fromCache: 0,
    ...changes,
  });
  const vulnerability = (name: string, id: string): Dependencies["vulnerabilities"][number] => ({
    id,
    aliases: [],
    ecosystem: "npm",
    package: name,
    version: "1.0.0",
    locations: [],
    severity: "high",
    summary: "",
    sources: ["osv"],
    references: [],
  });
  const dependencies = (sources: Source[], vulnerabilities: Dependencies["vulnerabilities"] = []) =>
    summaryOf((r) => (r.dependencies = { manifests: [], packages: 5, sources, vulnerabilities })).then((text) =>
      text.slice(text.indexOf("  Dependencies"), text.indexOf("  Tests")),
    );

  it("say that nothing was found, by which sources", async () => {
    expect(
      await dependencies([
        source("osv"),
        source("github", { status: "disabled" }),
        source("nvd", { status: "ok", total: 0, checked: 0 }),
      ]),
    ).toBe("  Dependencies    no known vulnerabilities  5 packages; OSV ✓ GitHub – NVD –\n");
  });

  it("count the open vulnerabilities and their packages, without the ignored ones", async () => {
    const ignored = { ...vulnerability("c", "3"), ignored: { reason: "not reachable" } };

    expect(await dependencies([source("osv")], [vulnerability("a", "1"), vulnerability("a", "2"), ignored])).toBe(
      "  Dependencies    2 known vulnerabilities in 1 package(s)  5 packages; OSV ✓\n",
    );
  });

  it("say what could not be checked", async () => {
    const partial = source("osv", { status: "partial", checked: 3, message: "timeout" });

    expect(await dependencies([partial])).toBe(
      "  Dependencies    no known vulnerabilities in what could be checked  5 packages; OSV !\n" +
        "    OSV.dev: 3/5 checked – timeout\n",
    );

    expect(await dependencies([partial], [vulnerability("a", "1")])).toContain(
      "1 known vulnerabilities in 1 package(s) (incomplete)",
    );

    expect(await dependencies([source("osv", { status: "failed", checked: 0 })])).toBe(
      "  Dependencies    not checked: no advisory source answered  5 packages; OSV ✗\n    OSV.dev: nothing checked\n",
    );
  });
});

describe("the missing tests and coverage of the summary", () => {
  const missing = (fix: string, runner = false) => ({
    reason: "not-configured" as const,
    message: "no report found",
    fix,
    ...(runner && { runner: { name: "vitest", command: "npx vitest" } }),
  });

  it("say how to get each", async () => {
    const text = await summaryOf((r) => {
      r.analysis.missingData = { tests: missing("run the tests"), coverage: missing("measure it") } as never;
    });

    expect(text).toContain(
      "  Tests           no data  no report found\n    Tests: run the tests\n    Coverage: measure it\n",
    );
  });

  it("say it once when one command gives both", async () => {
    const text = await summaryOf((r) => {
      r.analysis.missingData = { tests: missing("run it", true), coverage: missing("run it all", true) } as never;
    });

    expect(text).toContain("no report found\n    Tests and coverage: run it all\n");
  });
});

describe("the diagnostics of the summary", () => {
  const diagnostic = (level: Diagnostic["level"], message: string, file?: string, source = "core"): Diagnostic => ({
    level,
    source,
    message,
    ...(file !== undefined && { path: file }),
  });
  const shown = async (diagnostics: Diagnostic[]) => {
    const text = await summaryOf((r) => (r.diagnostics = diagnostics));

    return text.slice(text.indexOf("very high 0") + 13, text.indexOf("Report:"));
  };

  it("group the same message, with its count and first files", async () => {
    expect(
      await shown([
        diagnostic("error", "broken\nsecond line", "a.ts"),
        diagnostic("warning", "slow"),
        diagnostic("warning", "slow"),
        ...["a", "b", "c", "d"].map((f) => diagnostic("warning", "odd", f)),
        ...["a", "b"].map((f) => diagnostic("warning", "even", f)),
        diagnostic("info", "not shown"),
      ]),
    ).toBe(
      [
        "1 analysis error(s):",
        "  core: a.ts: broken",
        "8 warning(s):",
        "  core: slow (2×)",
        "  core: 4× (a, b, c, …): odd",
        "  core: 2× (a, b): even",
        "",
        "",
      ].join("\n"),
    );
  });

  it("list twelve and point to the report for the others", async () => {
    const many = (level: Diagnostic["level"]) =>
      Array.from({ length: 14 }, (_, i) => diagnostic(level, `${level} ${i}`));
    const text = await shown([...many("error"), ...many("warning")]);

    expect(text).toContain("  core: error 11\n  … see diagnostics in the report\n14 warning(s):\n");
    expect(text).toContain("  core: warning 11\n  … 2 more in the diagnostics of the report\n");
  });

  it("count the security warnings apart", async () => {
    expect(await shown([diagnostic("warning", "link", "a", "security")])).toBe(
      "1 security warning(s) – listed above\n\n",
    );
  });
});
