import type { Issue, MissingData } from "@qualis/schema";
import { CoverageImport, type CoverageData } from "../coverage/index.js";
import { DependencyChecker, type DependencyCheck } from "../dependencies/index.js";
import { DependencyIssues } from "../dependencies/dependency-issues.js";
import type { CpdInput } from "../duplication/cpd-input.js";
import { DuplicationDetector } from "../duplication/duplication-detector.js";
import { FileDiscovery } from "../file-discovery.js";
import { ProjectBoundary } from "../project-boundary.js";
import type { RuleResolution } from "../rule-resolution.js";
import { MissingDataAdvice } from "../missing-data-advice.js";
import type { MissingDataContext } from "../missing-data-context.js";
import { TestRunnerDetector } from "../test-runner-detector.js";
import { TestReports } from "../test-reports/index.js";
import type { RunContext } from "./run-context.js";
import { ReportFiles } from "./report-files.js";
import type { AnalyzedFile } from "./issues-phase.js";
import type { CommandRun, FreshnessCheck } from "./setup-phase.js";

export type CoverageInput = {
  data: CoverageData;
  /** The reports read. */
  files: string[];
  /** Why there is no coverage, when there is none: the quality gate reports it. */
  missing: string | null;
  /** Source files counted as not covered because no report names them. */
  notInReports: Set<string>;
};

type DependencyInput = {
  check: DependencyCheck | null;
  issues: Issue[];
};

export class InputsPhase {
  /** Duplicated blocks of the production code (`duplication.enabled`, less `duplication.exclude`). */
  static findDuplications(ctx: RunContext, main: AnalyzedFile[]) {
    const { duplication } = ctx.config;
    const excluded = FileDiscovery.matcher(duplication.exclude);
    const inputs: CpdInput[] = duplication.enabled
      ? main
          .filter((a) => a.analysis.cpdTokens && !excluded(a.file.path))
          .map((a) => ({ path: a.file.path, tokens: a.analysis.cpdTokens! }))
      : [];

    return DuplicationDetector.detect(inputs, duplication.minTokens, duplication.minLines);
  }

  /** Reads the coverage reports and, with `coverage.missingFiles: uncovered`, counts the files they leave out as not covered. */
  static async readCoverage(
    ctx: RunContext,
    analyzed: AnalyzedFile[],
    checkFreshness: FreshnessCheck,
  ): Promise<CoverageInput> {
    const files = await ReportFiles.glob(ctx.config.coverageReports, ctx.baseDir, ctx.outsideReport);
    let missing = InputsPhase.coverageMissing(ctx, files);

    await checkFreshness(files, "coverage");

    let data: CoverageData = new Map();

    if (files.length > 0) {
      const imported = await CoverageImport.run(files, ctx.baseDir, new Set(analyzed.map((a) => a.file.path)));

      data = imported.data;

      for (const w of imported.warnings) {
        ctx.diag("warning", "core", w);
      }

      if (data.size === 0) {
        missing = `the coverage reports (${files.map(ctx.reportName).join(", ")}) name none of the analysed files`;
        ctx.diag("warning", "core", `Coverage: ${missing}; check the paths in the reports`);
      }
    }

    const notInReports = data.size > 0 ? InputsPhase.completeCoverage(ctx, data, analyzed) : new Set<string>();

    return { data, files, missing, notInReports };
  }

  /** Why there is no coverage before the reports are read: none configured, or none found. */
  private static coverageMissing(ctx: RunContext, files: string[]): string | null {
    const reports = ctx.config.coverageReports;

    if (reports.length === 0) {
      return "no coverage report is configured (coverage.reports)";
    }

    if (files.length > 0) {
      return null;
    }

    if (ctx.overrides.coverageReports) {
      throw new Error(`Coverage report ${reports.join(", ")}: no such file`);
    }

    ctx.diag("warning", "core", `No coverage report matches ${reports.join(", ")}`);

    return `no file matches the coverage reports ${reports.join(", ")}`;
  }

  /**
   * Drops the test and excluded files from the coverage and, with `coverage.missingFiles: uncovered`, adds the source
   * files the reports leave out as not covered. Returns those files.
   */
  private static completeCoverage(ctx: RunContext, data: CoverageData, analyzed: AnalyzedFile[]): Set<string> {
    const { config } = ctx;
    const isTest = FileDiscovery.matcher(config.testSources);
    const coverageExcluded = FileDiscovery.matcher(config.coverageExclude);
    const excluded = (file: string) => isTest(file) || coverageExcluded(file);
    const notInReports = new Set<string>();

    for (const file of data.keys()) {
      if (excluded(file)) {
        data.delete(file);
      }
    }

    if (config.coverageMissingFiles !== "uncovered") {
      return notInReports;
    }

    // A language is measured when at least one of its files is in a report;
    // its other source files were never loaded by the tests.
    const measured = new Set(analyzed.filter((a) => data.has(a.file.path)).map((a) => a.file.language));

    for (const a of analyzed) {
      const lines = a.analysis.executableLines ?? [...a.codeLines];

      // A file of declarations only (e.g. an interface) has nothing to execute.
      if (!data.has(a.file.path) && measured.has(a.file.language) && !excluded(a.file.path) && lines.length > 0) {
        data.set(a.file.path, new Map(lines.map((line) => [line, { hits: 0, conditions: 0, coveredConditions: 0 }])));
        notInReports.add(a.file.path);
      }
    }

    if (notInReports.size > 0) {
      ctx.diag(
        "info",
        "core",
        `${notInReports.size} source file(s) not in any coverage report are counted as not covered`,
      );
    }

    return notInReports;
  }

  /** Reads the test reports. `missing` says why there are no test results, when there are none. */
  static async readTests(ctx: RunContext, checkFreshness: FreshnessCheck) {
    const { config, baseDir, diag } = ctx;
    const files = await ReportFiles.glob(config.testReports, baseDir, ctx.outsideReport);
    let missing: string | null =
      config.testReports.length === 0 ? "no test report is configured (tests.reports)" : null;

    if (config.testReports.length > 0 && files.length === 0) {
      missing = `no file matches the test reports ${config.testReports.join(", ")}`;

      if (ctx.overrides.testReports) {
        throw new Error(`Test report ${config.testReports.join(", ")}: no such file`);
      }

      diag("warning", "core", `No test report matches ${config.testReports.join(", ")}`);
    }

    await checkFreshness(files, "test");
    const results = files.length > 0 ? await TestReports.read(files, baseDir) : null;

    for (const w of results?.warnings ?? []) {
      diag("warning", "core", w);
    }

    return { results, files, missing };
  }

  /** Known vulnerabilities of the locked package versions; their rule joins the active rules when it raises issues. */
  static async checkVulnerabilities(
    ctx: RunContext,
    rules: RuleResolution,
    changed: Map<string, number[] | "all"> | null,
  ): Promise<DependencyInput> {
    const { config, options, baseDir, diag } = ctx;

    if (
      !options.trustProject &&
      config.dependencies.cacheDir &&
      config.dependencies.cacheDir !== DependencyChecker.defaultCacheDir()
    ) {
      // dependencies.cacheDir of an untrusted configuration must not make Qualis write elsewhere on the machine.
      try {
        await ProjectBoundary.assertInside(baseDir, config.dependencies.cacheDir, "dependencies.cacheDir");
      } catch (error) {
        diag(
          "warning",
          "security",
          `${(error as Error).message.replace(/\. Pass --output.*$/, "")}; the default cache folder was used instead`,
        );

        config.dependencies.cacheDir = DependencyChecker.defaultCacheDir();
      }
    }

    if (!config.dependencies.enabled) {
      diag("info", "dependencies", "Dependency vulnerability check disabled");

      return { check: null, issues: [] };
    }

    const check = await DependencyChecker.check({
      baseDir,
      // A manifest in these folders is often a copy made by a build.
      exclude: [...config.exclude, "**/bin/**", "**/build/**", "**/coverage/**"],
      options: config.dependencies,
      ...(options.fetch && { fetch: options.fetch }),
      ...(options.clock && { clock: options.clock }),
    });

    for (const n of check.notes) {
      diag(n.level, "dependencies", n.message);
    }

    if (check.report.manifests.length === 0) {
      diag("info", "dependencies", "No lockfile or project file with dependencies found");
    }

    const setting = config.rules[DependencyChecker.RULE_ID];
    const rule =
      check.issues.length > 0
        ? DependencyIssues.dependencyRule(
            setting,
            check.issues.map((i) => i.vulnerability.ecosystem),
          )
        : null;

    if (rule) {
      rules.active.set(rule.id, rule);
    } else if (check.issues.length) {
      diag(
        "info",
        "dependencies",
        `${check.issues.length} vulnerable dependency issue(s) not raised: rule ${DependencyChecker.RULE_ID} is off`,
      );
    }

    return { check, issues: rule ? DependencyIssues.toIssues(check.issues, rule, setting, changed) : [] };
  }

  /** Why tests or coverage are missing, and how to get them, instead of leaving them empty. */
  static async explainMissingData(
    ctx: RunContext,
    analyzed: AnalyzedFile[],
    coverage: CoverageInput,
    tests: Awaited<ReturnType<typeof InputsPhase.readTests>>,
    commands: CommandRun,
  ): Promise<{ tests?: MissingData; coverage?: MissingData }> {
    const { config } = ctx;
    const missing: { tests?: MissingData; coverage?: MissingData } = {};

    if (tests.results && !coverage.missing) {
      return missing;
    }

    const context: MissingDataContext = {
      runner: await TestRunnerDetector.detect(ctx.baseDir),
      testFiles: analyzed.filter((a) => a.test).length,
      skippedCommands: commands.skipped,
      ranCommands: config.testCommands,
      failedCommands: commands.failed,
    };

    if (!tests.results) {
      missing.tests = MissingDataAdvice.tests(
        config.testReports.length === 0 ? "not-configured" : "no-match",
        config.testReports,
        context,
      );
    }

    if (coverage.missing) {
      let reason: "not-configured" | "no-match" | "unmatched-files" = "unmatched-files";

      if (config.coverageReports.length === 0) {
        reason = "not-configured";
      } else if (coverage.files.length === 0) {
        reason = "no-match";
      }

      missing.coverage = MissingDataAdvice.coverage(reason, config.coverageReports, coverage.missing, context);
    }

    return missing;
  }
}
