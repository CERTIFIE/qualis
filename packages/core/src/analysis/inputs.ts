import type { Issue, MissingData } from "@qualis/schema";
import { importCoverage, type CoverageData } from "../coverage.js";
import { checkDependencies, defaultCacheDir, DEPENDENCY_RULE_ID, type DependencyCheck } from "../dependencies/index.js";
import { dependencyRule, toIssues } from "../dependencies/issues.js";
import { detectDuplications, type CpdInput } from "../duplication.js";
import { matcher } from "../files.js";
import { assertInsideProject } from "../paths.js";
import type { RuleResolution } from "../rules.js";
import { missingCoverage, missingTests, type MissingDataContext } from "../missing-data.js";
import { detectTestRunner } from "../test-runners.js";
import { importTests } from "../tests.js";
import { globReports, type RunContext } from "./context.js";
import type { AnalyzedFile } from "./issues.js";
import type { CommandRun, FreshnessCheck } from "./setup.js";

/** Duplicated blocks of the production code (`duplication.enabled`, less `duplication.exclude`). */
export function findDuplications(ctx: RunContext, main: AnalyzedFile[]) {
  const { duplication } = ctx.config;
  const excluded = matcher(duplication.exclude);
  const inputs: CpdInput[] = duplication.enabled
    ? main.filter((a) => a.analysis.cpdTokens && !excluded(a.file.path)).map((a) => ({ path: a.file.path, tokens: a.analysis.cpdTokens! }))
    : [];

  return detectDuplications(inputs, duplication.minTokens, duplication.minLines);
}

export interface CoverageInput {
  data: CoverageData;
  /** The reports read. */
  files: string[];
  /** Why there is no coverage, when there is none: the quality gate reports it. */
  missing: string | null;
  /** Source files counted as not covered because no report names them. */
  notInReports: Set<string>;
}

/** Reads the coverage reports and, with `coverage.missingFiles: uncovered`, counts the files they leave out as not covered. */
export async function readCoverage(ctx: RunContext, analyzed: AnalyzedFile[], checkFreshness: FreshnessCheck): Promise<CoverageInput> {
  const { config, baseDir, diag } = ctx;
  const files = await globReports(config.coverageReports, baseDir, ctx.outsideReport);
  let missing: string | null = null;

  if (config.coverageReports.length === 0) {
    missing = "no coverage report is configured (coverage.reports)";
  } else if (files.length === 0) {
    missing = `no file matches the coverage reports ${config.coverageReports.join(", ")}`;

    if (ctx.overrides.coverageReports) {
      throw new Error(`Coverage report ${config.coverageReports.join(", ")}: no such file`);
    }

    diag("warning", "core", `No coverage report matches ${config.coverageReports.join(", ")}`);
  }

  await checkFreshness(files, "coverage");
  let data: CoverageData = new Map();

  if (files.length > 0) {
    const imported = await importCoverage(files, baseDir, new Set(analyzed.map((a) => a.file.path)));

    data = imported.data;

    for (const w of imported.warnings) {
      diag("warning", "core", w);
    }

    if (data.size === 0) {
      missing = `the coverage reports (${files.map(ctx.reportName).join(", ")}) name none of the analysed files`;
      diag("warning", "core", `Coverage: ${missing}; check the paths in the reports`);
    }
  }

  const notInReports = new Set<string>();

  if (data.size > 0) {
    const isTest = matcher(config.testSources);
    const coverageExcluded = matcher(config.coverageExclude);
    const excluded = (file: string) => isTest(file) || coverageExcluded(file);

    for (const file of [...data.keys()]) {
      if (excluded(file)) {
        data.delete(file);
      }
    }

    if (config.coverageMissingFiles === "uncovered") {
      // A language is measured when at least one of its files is in a report;
      // its other source files were never loaded by the tests.
      const measured = new Set(analyzed.filter((a) => data.has(a.file.path)).map((a) => a.file.language));

      for (const a of analyzed) {
        if (data.has(a.file.path) || !measured.has(a.file.language) || excluded(a.file.path)) {
          continue;
        }

        const lines = a.analysis.executableLines ?? [...a.codeLines];

        if (lines.length === 0) {
          // declarations only (e.g. an interface): nothing to execute
          continue;
        }

        data.set(a.file.path, new Map(lines.map((line) => [line, { hits: 0, conditions: 0, coveredConditions: 0 }])));
        notInReports.add(a.file.path);
      }

      if (notInReports.size > 0) {
        diag("info", "core", `${notInReports.size} source file(s) not in any coverage report are counted as not covered`);
      }
    }
  }

  return { data, files, missing, notInReports };
}

/** Reads the test reports. `missing` says why there are no test results, when there are none. */
export async function readTests(ctx: RunContext, checkFreshness: FreshnessCheck) {
  const { config, baseDir, diag } = ctx;
  const files = await globReports(config.testReports, baseDir, ctx.outsideReport);
  let missing: string | null = config.testReports.length === 0 ? "no test report is configured (tests.reports)" : null;

  if (config.testReports.length > 0 && files.length === 0) {
    missing = `no file matches the test reports ${config.testReports.join(", ")}`;

    if (ctx.overrides.testReports) {
      throw new Error(`Test report ${config.testReports.join(", ")}: no such file`);
    }

    diag("warning", "core", `No test report matches ${config.testReports.join(", ")}`);
  }

  await checkFreshness(files, "test");
  const results = files.length > 0 ? await importTests(files, baseDir) : null;

  for (const w of results?.warnings ?? []) {
    diag("warning", "core", w);
  }

  return { results, files, missing };
}

export interface DependencyInput {
  check: DependencyCheck | null;
  issues: Issue[];
}

/** Known vulnerabilities of the locked package versions; their rule joins the active rules when it raises issues. */
export async function checkVulnerabilities(ctx: RunContext, rules: RuleResolution, changed: Map<string, number[] | "all"> | null): Promise<DependencyInput> {
  const { config, options, baseDir, diag } = ctx;

  if (!options.trustProject && config.dependencies.cacheDir && config.dependencies.cacheDir !== defaultCacheDir()) {
    // dependencies.cacheDir of an untrusted configuration must not make Qualis write elsewhere on the machine.
    try {
      await assertInsideProject(baseDir, config.dependencies.cacheDir, "dependencies.cacheDir");
    } catch (error) {
      diag("warning", "security", `${(error as Error).message.replace(/\. Pass --output.*$/, "")}; the default cache folder was used instead`);
      config.dependencies.cacheDir = defaultCacheDir();
    }
  }

  if (!config.dependencies.enabled) {
    diag("info", "dependencies", "Dependency vulnerability check disabled");

    return { check: null, issues: [] };
  }

  const check = await checkDependencies({ baseDir, exclude: config.exclude, options: config.dependencies, ...(options.fetch && { fetch: options.fetch }) });

  for (const n of check.notes) {
    diag(n.level, "dependencies", n.message);
  }

  if (check.report.manifests.length === 0) {
    diag("info", "dependencies", "No lockfile or project file with dependencies found");
  }

  const setting = config.rules[DEPENDENCY_RULE_ID];
  const rule = check.issues.length > 0 ? dependencyRule(setting, check.issues.map((i) => i.vulnerability.ecosystem)) : null;

  if (rule) {
    rules.active.set(rule.id, rule);
  } else if (check.issues.length) {
    diag("info", "dependencies", `${check.issues.length} vulnerable dependency issue(s) not raised: rule ${DEPENDENCY_RULE_ID} is off`);
  }

  return { check, issues: rule ? toIssues(check.issues, rule, setting, changed) : [] };
}

/** Why tests or coverage are missing, and how to get them, instead of leaving them empty. */
export async function explainMissingData(
  ctx: RunContext,
  analyzed: AnalyzedFile[],
  coverage: CoverageInput,
  tests: Awaited<ReturnType<typeof readTests>>,
  commands: CommandRun,
): Promise<{ tests?: MissingData; coverage?: MissingData }> {
  const { config } = ctx;
  const missing: { tests?: MissingData; coverage?: MissingData } = {};

  if (tests.results && !coverage.missing) {
    return missing;
  }

  const context: MissingDataContext = {
    runner: await detectTestRunner(ctx.baseDir),
    testFiles: analyzed.filter((a) => a.test).length,
    skippedCommands: commands.skipped,
    ranCommands: config.testCommands,
    failedCommands: commands.failed,
  };

  if (!tests.results) {
    missing.tests = missingTests(config.testReports.length === 0 ? "not-configured" : "no-match", config.testReports, context);
  }

  if (coverage.missing) {
    missing.coverage = missingCoverage(
      config.coverageReports.length === 0 ? "not-configured" : coverage.files.length === 0 ? "no-match" : "unmatched-files",
      config.coverageReports,
      coverage.missing,
      context,
    );
  }

  return missing;
}
