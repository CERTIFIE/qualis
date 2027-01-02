import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  REPORT_SCHEMA_VERSION,
  type ActiveRule,
  type EnvironmentReport,
  type Issue,
  type PluginInfo,
  type Report,
} from "@qualis/schema";
import { AnalysisContext } from "./analysis/analysis-context.js";
import type { AnalyzedFile } from "./analysis/issues-phase.js";
import { EnvironmentPhase } from "./analysis/environment-phase.js";
import { ExternalPhase } from "./analysis/external-phase.js";
import type { ExternalIssues } from "./analysis/external-issues.js";
import { InputsPhase } from "./analysis/inputs-phase.js";
import { IssuesPhase } from "./analysis/issues-phase.js";
import { MeasuresPhase } from "./analysis/measures-phase.js";
import { PluginsPhase, type PluginRun } from "./analysis/plugins-phase.js";
import type { RunContext } from "./analysis/run-context.js";
import { SensitivePhase, type SensitiveIssues } from "./analysis/sensitive-phase.js";
import { SourceTextPhase } from "./analysis/source-text-phase.js";
import { SetupPhase, type CommandRun, type NewCode } from "./analysis/setup-phase.js";
import { TagsPhase } from "./analysis/tags-phase.js";
import type { AnalyzeOptions } from "./analyze-options.js";
import { ConfigResolver } from "./config/config-resolver.js";
import type { ResolvedConfig } from "./config/resolved-config.js";
import { CoreVersion } from "./core-version.js";
import { QualityGate } from "./gate/quality-gate.js";
import type { PluginHandle } from "./plugins/plugin-handle.js";
import { PosixPaths } from "./posix-paths.js";
import { ReportFingerprint } from "./report-fingerprint.js";
import { Strings } from "./strings.js";
import type { ProjectTags } from "./tags/project-tags.js";

/** What the analysis of the files gives the later phases. */
type FileResults = {
  pluginInfos: PluginInfo[];
  run: PluginRun;
  external: ExternalIssues;
  analyzed: AnalyzedFile[];
  environment: EnvironmentReport;
  tags: ProjectTags;
  sensitive: SensitiveIssues;
  /** Issues on the characters of the files that no language plugin analyses. */
  textIssues: Issue[];
};

/** What the phases after the files give the report. */
type Findings = {
  duplication: Awaited<ReturnType<typeof InputsPhase.findDuplications>>;
  coverage: Awaited<ReturnType<typeof InputsPhase.readCoverage>>;
  tests: Awaited<ReturnType<typeof InputsPhase.readTests>>;
  missingData: Awaited<ReturnType<typeof InputsPhase.explainMissingData>>;
  dependencies: Awaited<ReturnType<typeof InputsPhase.checkVulnerabilities>>;
  measures: Awaited<ReturnType<Analyzer["measure"]>>;
};

/**
 * Runs a complete analysis and returns the report. Each phase is a class of `analysis/`; this one runs them in
 * order and records the time each one takes in `analysis.phases`.
 */
export class Analyzer {
  private readonly started = new Date();

  private constructor(
    private readonly ctx: RunContext,
    private readonly configCommands: string[],
    private readonly options: AnalyzeOptions,
  ) {}

  static async analyze(options: AnalyzeOptions): Promise<Report> {
    const { config, configCommands } = Analyzer.resolveConfiguration(options);

    return new Analyzer(AnalysisContext.create(options, config), configCommands, options).run();
  }

  /** The configuration with the caller's overrides applied, and the `tests.run` commands of the configuration file. */
  static resolveConfiguration(options: AnalyzeOptions): { config: ResolvedConfig; configCommands: string[] } {
    const config = ConfigResolver.load(options.baseDir, options.configFile, {
      ...(options.parentConfig !== undefined && { parent: options.parentConfig }),
    });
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

    QualityGate.checkConditions(config.qualityGate.conditions);

    return { config, configCommands };
  }

  private async run(): Promise<Report> {
    const { ctx } = this;
    const { config } = ctx;

    // A configuration found above the analysed folder changes its rules, gate and output: say where it comes from.
    if (config.inheritedFrom !== null && this.options.parentConfig === undefined) {
      ctx.diag(
        "info",
        "config",
        `The configuration ${config.inheritedFrom} applies too: this folder is a member of its solution ("extends": false in this folder's configuration to ignore it)`,
      );
    }

    const commands = await AnalysisContext.timed(ctx, "commands", () =>
      SetupPhase.runTestCommands(ctx, this.configCommands),
    );
    const newCode = await AnalysisContext.timed(ctx, "vcs", () => SetupPhase.detectChanges(ctx));
    const plugins: PluginHandle[] = [];

    try {
      const files = await this.analyzeFiles(plugins, newCode);
      const findings = await this.find(files, commands, newCode);

      return ReportFingerprint.add(this.report(files, findings, newCode));
    } finally {
      await Promise.all(plugins.map((p) => p.dispose().catch(() => undefined)));
    }
  }

  /** Loads the plugins, analyses the files, imports the external issues and collects the issues of each file. */
  private async analyzeFiles(plugins: PluginHandle[], newCode: NewCode): Promise<FileResults> {
    const { ctx } = this;
    const pluginInfos = await AnalysisContext.timed(ctx, "plugins", () => SetupPhase.loadPlugins(ctx, plugins));
    const { run, environment, tags } = await AnalysisContext.timed(ctx, "files", async () => ({
      run: await PluginsPhase.runPlugins(ctx, plugins),
      environment: await EnvironmentPhase.run(ctx, newCode),
      tags: await TagsPhase.run(ctx),
    }));

    ctx.progress({ type: "phase", name: "external issues" });

    const external = await AnalysisContext.timed(ctx, "external issues", () => ExternalPhase.run(ctx, run));
    const analyzed = IssuesPhase.collectIssues(ctx, run, external, newCode.changed);

    const sensitive = await AnalysisContext.timed(ctx, "files", () => SensitivePhase.run(ctx, run, analyzed, newCode));
    const textIssues = await AnalysisContext.timed(ctx, "files", () =>
      SourceTextPhase.run(ctx, run, analyzed, newCode.changed),
    );

    analyzed.sort((a, b) => Strings.compare(a.file.path, b.file.path));

    return { pluginInfos, run, external, analyzed, environment, tags, sensitive, textIssues };
  }

  /** Duplication, coverage, tests, dependencies and measures. */
  private async find(files: FileResults, commands: CommandRun, newCode: NewCode): Promise<Findings> {
    const { ctx } = this;
    const { analyzed, run } = files;

    ctx.progress({ type: "phase", name: "duplication" });

    const duplication = await AnalysisContext.timed(ctx, "duplication", () =>
      InputsPhase.findDuplications(
        ctx,
        analyzed.filter((a) => !a.test),
      ),
    );

    ctx.progress({ type: "phase", name: "coverage" });

    const coverage = await AnalysisContext.timed(ctx, "coverage", () =>
      InputsPhase.readCoverage(ctx, analyzed, commands.checkFreshness),
    );

    ctx.progress({ type: "phase", name: "tests" });

    const { tests, missingData } = await AnalysisContext.timed(ctx, "tests", async () => {
      const read = await InputsPhase.readTests(ctx, commands.checkFreshness);

      return {
        tests: read,
        missingData: await InputsPhase.explainMissingData(ctx, analyzed, coverage, read, commands),
      };
    });

    ctx.progress({ type: "phase", name: "dependencies" });

    const dependencies = await AnalysisContext.timed(ctx, "dependencies", () =>
      InputsPhase.checkVulnerabilities(ctx, run.rules, newCode.changed),
    );

    ctx.progress({ type: "phase", name: "measures" });

    const partial = { duplication, coverage, tests, missingData, dependencies };
    const measures = await AnalysisContext.timed(ctx, "measures", () => this.measure(files, partial, newCode));

    return { ...partial, measures };
  }

  private measure(files: FileResults, found: Omit<Findings, "measures">, newCode: NewCode) {
    const { ctx } = this;
    const { analyzed, run, sensitive, textIssues } = files;
    const { duplication, coverage, tests, dependencies } = found;
    const inputs = {
      analyzed,
      issues: [...analyzed.flatMap((a) => a.issues), ...sensitive.issues, ...textIssues, ...dependencies.issues],
      duplication,
      coverage,
      tests: tests.results,
      failed: run.failed,
      dependencies: dependencies.check,
    };
    const overall = MeasuresPhase.overallMeasures(ctx, inputs);
    const newCodeResult = MeasuresPhase.newCodeMeasures(ctx, inputs, newCode);
    const gate = MeasuresPhase.qualityGate(
      ctx,
      overall,
      newCodeResult,
      newCode.status,
      coverage,
      tests.missing,
      dependencies.check,
    );

    return {
      overall,
      newCodeResult,
      gate,
      files: MeasuresPhase.fileReports(ctx, analyzed, duplication, coverage, sensitive.values),
      issues: inputs.issues,
    };
  }

  private report(files: FileResults, found: Findings, newCode: NewCode): Report {
    const { ctx } = this;
    const { config, baseDir } = ctx;
    const { duplication, coverage, tests, missingData, dependencies } = found;
    const { overall, newCodeResult, gate, issues } = found.measures;
    const usedRules: ActiveRule[] = [...files.run.rules.active.values()].sort((a, b) => Strings.compare(a.id, b.id));
    const relative = (file: string) => PosixPaths.toPosix(path.relative(baseDir, file));
    const finished = new Date();

    return {
      schemaVersion: REPORT_SCHEMA_VERSION,
      tool: { name: "qualis", version: CoreVersion.VALUE, plugins: files.pluginInfos },
      project: Analyzer.project(config, files.tags),
      analysis: {
        id: randomUUID(),
        startedAt: this.started.toISOString(),
        finishedAt: finished.toISOString(),
        durationMs: finished.getTime() - this.started.getTime(),
        vcs: newCode.vcs,
        newCode: newCode.baseline
          ? { reference: newCode.baseline.reference, baseRevision: newCode.baseline.baseRevision }
          : null,
        ...(newCode.status && { newCodeStatus: newCode.status }),
        ...(Object.keys(missingData).length > 0 && { missingData }),
        parameters: Analyzer.parameters(config, dependencies.check !== null),
        phases: ctx.phases,
      },
      qualityGate: gate,
      measures: { overall, newCode: newCodeResult },
      files: found.measures.files,
      issues: issues.sort(
        (a, b) =>
          Strings.compare(a.path, b.path) ||
          a.range.startLine - b.range.startLine ||
          a.range.startColumn - b.range.startColumn ||
          Strings.compare(a.ruleId, b.ruleId),
      ),
      rules: usedRules,
      duplications: duplication.groups,
      tests: tests.results ? { reports: tests.files.map(relative), suites: tests.results.suites } : null,
      coverageReports: coverage.files.map(relative),
      ...(files.external.files.length > 0 && { externalIssueReports: files.external.files.map(ctx.reportName) }),
      ...(dependencies.check && { dependencies: dependencies.check.report }),
      environment: files.environment,
      diagnostics: ctx.diagnostics,
    };
  }

  private static project({ project: { key, name } }: ResolvedConfig, { tags, files }: ProjectTags): Report["project"] {
    return { key, name, tags, ...(Object.keys(files).length > 0 && { tagFiles: files }) };
  }

  /** The parameters of the analysis the report records, the dependency check's only when it ran. */
  private static parameters(config: ResolvedConfig, dependenciesChecked: boolean) {
    return {
      ratings: { ...config.ratings, maintainabilityThresholds: [...config.ratings.maintainabilityThresholds] },
      duplication: {
        enabled: config.duplication.enabled,
        minTokens: config.duplication.minTokens,
        minLines: config.duplication.minLines,
      },
      coverage: { missingFiles: config.coverageMissingFiles },
      ...(dependenciesChecked && {
        dependencies: {
          sources: [...config.dependencies.sources],
          offline: config.dependencies.offline,
          privatePackages: config.dependencies.privatePackages,
          skipPaths: [...config.dependencies.skipPaths],
          ignored: config.dependencies.ignore.map((i) => i.id),
        },
      }),
    };
  }
}
