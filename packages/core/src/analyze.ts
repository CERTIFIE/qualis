import { assertInsideProject, compareStrings, toPosix } from "./paths.js";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { REPORT_SCHEMA_VERSION, type ActiveRule, type NoDataPolicy, type PluginInfo, type Report } from "@qualis/schema";
import type { Logger } from "@qualis/plugin-api";
import { loadConfig, type ParentConfig, type ResolvedConfig } from "./config.js";
import type { FetchLike } from "./dependencies/sources.js";
import { checkConditions } from "./gate.js";
import type { PluginHandle } from "./plugins/host.js";
import { toSarif } from "./sarif.js";
import { CORE_VERSION } from "./version.js";
import { createContext, timed } from "./analysis/context.js";
import { importExternal } from "./analysis/external.js";
import { collectIssues } from "./analysis/issues.js";
import { checkVulnerabilities, explainMissingData, findDuplications, readCoverage, readTests } from "./analysis/inputs.js";
import { fileReports, newCodeMeasures, overallMeasures, qualityGate } from "./analysis/measures.js";
import { runPlugins } from "./analysis/plugins.js";
import { detectChanges, loadPlugins, runTestCommands } from "./analysis/setup.js";

export type ProgressEvent =
  | { type: "plugins-loaded"; plugins: PluginInfo[] }
  | { type: "command"; command: string; index: number; total: number }
  | { type: "files-discovered"; total: number }
  | { type: "file-analyzed"; path: string; done: number; total: number }
  | { type: "phase"; name: "external issues" | "duplication" | "coverage" | "tests" | "dependencies" | "measures" };

export interface AnalyzeOptions {
  /** Project root. */
  baseDir: string;
  /** Explicit configuration file; otherwise `qualis.config.json` is looked up in `baseDir`. */
  configFile?: string;
  /** Overrides applied on top of the configuration file. */
  overrides?: {
    newCodeReference?: string | null;
    coverageReports?: string[];
    testReports?: string[];
    /** Replaces `tests.run`; `[]` runs no command. */
    testCommands?: string[];
    externalIssueReports?: string[];
    includeSources?: boolean;
    /** `false` skips the dependency check; `offline` uses only the advisory cache. */
    dependencies?: { enabled?: boolean; offline?: boolean };
    /** Policy for the quality gate conditions without data, over `qualityGate.onNoData` (e.g. `fail` for `--strict`). */
    onNoData?: NoDataPolicy;
    /**
     * Policy when neither `onNoData` nor `qualityGate.onNoData` sets one (default `warn`); the CLI passes `fail` in
     * CI, so that a pipeline never passes on data it does not have unless its configuration says so.
     */
    onNoDataDefault?: NoDataPolicy;
  };
  /** Extra trusted directories to resolve plugin packages from (e.g. where the CLI is installed). */
  resolvePluginsFrom?: string[];
  /**
   * Whether the analysed project's own code may run (default false). Trust allows the `tests.run` commands of
   * its configuration, plugins its configuration names by path or command, and plugin packages installed in the
   * project. Without it those commands are skipped (with a warning) and those plugins are refused. Commands
   * passed as `overrides.testCommands` come from the caller and always run.
   */
  trustProject?: boolean;
  /** Solution root whose configuration this project inherits (default: looked up in the parent folders; null: none). */
  parentConfig?: ParentConfig | null;
  /** Validate in-process plugin results against the schema (slower; process plugins are always validated). */
  strictPlugins?: boolean;
  log?: Logger;
  onProgress?: (event: ProgressEvent) => void;
  /** Receives the output of the `tests.run` commands as they write it (default: discarded). */
  onCommandOutput?: (chunk: string) => void;
  /** HTTP client of the dependency check (default: the global `fetch`); for tests. */
  fetch?: FetchLike;
}

/** The configuration with the caller's overrides applied, and the `tests.run` commands of the configuration file. */
function resolveConfiguration(options: AnalyzeOptions): { config: ResolvedConfig; configCommands: string[] } {
  const config = loadConfig(options.baseDir, options.configFile, { ...(options.parentConfig !== undefined && { parent: options.parentConfig }) });
  const o = options.overrides ?? {};

  if (o.newCodeReference !== undefined) {
    config.newCodeReference = o.newCodeReference;
  }

  if (o.coverageReports) {
    config.coverageReports = o.coverageReports;
  }

  if (o.testReports) {
    config.testReports = o.testReports;
  }

  const configCommands = config.testCommands;

  if (o.testCommands) {
    config.testCommands = o.testCommands;
  }

  if (o.externalIssueReports) {
    config.externalIssues.reports = o.externalIssueReports;
  }

  if (o.includeSources !== undefined) {
    config.output.includeSources = o.includeSources;
  }

  if (o.dependencies?.enabled !== undefined) {
    config.dependencies.enabled = o.dependencies.enabled;
  }

  if (o.dependencies?.offline !== undefined) {
    config.dependencies.offline = o.dependencies.offline;
  }

  checkConditions(config.qualityGate.conditions);

  return { config, configCommands };
}

const relative = (baseDir: string) => (file: string) => toPosix(path.relative(baseDir, file));

/**
 * Runs a complete analysis and returns the report. Each phase is a function of `analysis/`; this one runs them in
 * order and records the time each one takes in `analysis.phases`.
 */
export async function analyze(options: AnalyzeOptions): Promise<Report> {
  const started = new Date();
  const { config, configCommands } = resolveConfiguration(options);
  const ctx = createContext(options, config);
  const { baseDir } = ctx;

  const commands = await timed(ctx, "commands", () => runTestCommands(ctx, configCommands));
  const newCode = await timed(ctx, "vcs", () => detectChanges(ctx));

  const plugins: PluginHandle[] = [];

  try {
    const pluginInfos: PluginInfo[] = await timed(ctx, "plugins", () => loadPlugins(ctx, plugins));
    const run = await timed(ctx, "files", () => runPlugins(ctx, plugins));

    ctx.progress({ type: "phase", name: "external issues" });
    const external = await timed(ctx, "external issues", () => importExternal(ctx, run));
    const analyzed = collectIssues(ctx, run, external, newCode.changed);

    analyzed.sort((a, b) => compareStrings(a.file.path, b.file.path));

    ctx.progress({ type: "phase", name: "duplication" });
    const duplication = await timed(ctx, "duplication", () => findDuplications(ctx, analyzed.filter((a) => !a.test)));

    ctx.progress({ type: "phase", name: "coverage" });
    const coverage = await timed(ctx, "coverage", () => readCoverage(ctx, analyzed, commands.checkFreshness));

    ctx.progress({ type: "phase", name: "tests" });
    const { tests, missingData } = await timed(ctx, "tests", async () => {
      const tests = await readTests(ctx, commands.checkFreshness);

      return { tests, missingData: await explainMissingData(ctx, analyzed, coverage, tests, commands) };
    });

    ctx.progress({ type: "phase", name: "dependencies" });
    const dependencies = await timed(ctx, "dependencies", () => checkVulnerabilities(ctx, run.rules, newCode.changed));

    ctx.progress({ type: "phase", name: "measures" });
    const { overall, newCodeResult, gate, files, issues } = await timed(ctx, "measures", () => {
      const inputs = {
        analyzed,
        issues: [...analyzed.flatMap((a) => a.issues), ...dependencies.issues],
        duplication,
        coverage,
        tests: tests.results,
        failed: run.failed,
        dependencies: dependencies.check,
      };
      const overall = overallMeasures(ctx, inputs);
      const newCodeResult = newCodeMeasures(ctx, inputs, newCode);
      const gate = qualityGate(ctx, overall, newCodeResult, newCode.status, coverage, tests.missing, dependencies.check);

      return { overall, newCodeResult, gate, files: fileReports(ctx, analyzed, duplication, coverage), issues: inputs.issues };
    });

    const usedRules: ActiveRule[] = [...run.rules.active.values()].sort((a, b) => compareStrings(a.id, b.id));
    const finished = new Date();

    return {
      schemaVersion: REPORT_SCHEMA_VERSION,
      tool: { name: "qualis", version: CORE_VERSION, plugins: pluginInfos },
      project: config.project,
      analysis: {
        id: randomUUID(),
        startedAt: started.toISOString(),
        finishedAt: finished.toISOString(),
        durationMs: finished.getTime() - started.getTime(),
        vcs: newCode.vcs,
        newCode: newCode.baseline ? { reference: newCode.baseline.reference, baseRevision: newCode.baseline.baseRevision } : null,
        ...(newCode.status && { newCodeStatus: newCode.status }),
        ...(Object.keys(missingData).length > 0 && { missingData }),
        parameters: {
          ratings: { ...config.ratings, maintainabilityThresholds: [...config.ratings.maintainabilityThresholds] },
          duplication: { enabled: config.duplication.enabled, minTokens: config.duplication.minTokens, minLines: config.duplication.minLines },
          coverage: { missingFiles: config.coverageMissingFiles },
          ...(dependencies.check && {
            dependencies: {
              sources: [...config.dependencies.sources],
              offline: config.dependencies.offline,
              privatePackages: config.dependencies.privatePackages,
              skipPaths: [...config.dependencies.skipPaths],
              ignored: config.dependencies.ignore.map((i) => i.id),
            },
          }),
        },
        phases: ctx.phases,
      },
      qualityGate: gate,
      measures: { overall, newCode: newCodeResult },
      files,
      issues: issues.sort(
        (a, b) => compareStrings(a.path, b.path) || a.range.startLine - b.range.startLine || a.range.startColumn - b.range.startColumn || compareStrings(a.ruleId, b.ruleId),
      ),
      rules: usedRules,
      duplications: duplication.groups,
      tests: tests.results ? { reports: tests.files.map(relative(baseDir)), suites: tests.results.suites } : null,
      coverageReports: coverage.files.map(relative(baseDir)),
      ...(external.files.length > 0 && { externalIssueReports: external.files.map(ctx.reportName) }),
      ...(dependencies.check && { dependencies: dependencies.check.report }),
      diagnostics: ctx.diagnostics,
    };
  } finally {
    await Promise.all(plugins.map((p) => p.dispose().catch(() => undefined)));
  }
}

/** Writes a file through a temporary file and a rename, so that readers (the UI polls report.json) never see half of it. */
async function writeAtomic(file: string, content: string): Promise<void> {
  const temp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;

  try {
    await writeFile(temp, content);
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true });

    throw error;
  }
}

/**
 * Writes the report (and SARIF if requested) to the output directory, and keeps
 * a copy in `history/` pruned to the newest `history` analyses. Returns the written paths.
 */
export async function writeReport(
  report: Report,
  outputDir: string,
  formats: ("json" | "sarif")[],
  history = 0,
  options: { confineTo?: string } = {},
): Promise<string[]> {
  // The output folder of an untrusted project's configuration (or a committed .qualis link) must not lead elsewhere.
  if (options.confineTo) {
    await assertInsideProject(options.confineTo, outputDir, "The output folder");
  }

  await mkdir(outputDir, { recursive: true });
  const written: string[] = [];

  if (formats.includes("json")) {
    const file = path.join(outputDir, "report.json");

    await writeAtomic(file, JSON.stringify(report, null, 2) + "\n");
    written.push(file);
  }

  if (history > 0) {
    const dir = path.join(outputDir, "history");

    if (options.confineTo) {
      await assertInsideProject(options.confineTo, dir, "The history folder");
    }

    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${report.analysis.finishedAt.replace(/[-:.]/g, "")}.json`);

    await writeAtomic(file, JSON.stringify(report) + "\n");
    written.push(file);
    // Timestamped names sort chronologically.
    const kept = (await readdir(dir)).filter((f) => /^\d{8}T\d{6,9}Z\.json$/.test(f)).sort();

    for (const old of kept.slice(0, Math.max(0, kept.length - history))) {
      await rm(path.join(dir, old), { force: true });
    }
  }

  if (formats.includes("sarif")) {
    const file = path.join(outputDir, "report.sarif");

    await writeAtomic(file, JSON.stringify(toSarif(report), null, 2) + "\n");
    written.push(file);
  }

  return written;
}
