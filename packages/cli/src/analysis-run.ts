import path from "node:path";
import {
  Analyzer,
  ConfigResolver,
  ProjectFiles,
  ReportWriter,
  type AnalyzeOptions,
  type ParentConfig,
} from "@qualis/core";
import type { Report } from "@qualis/schema";
import type { AnalysisRunOptions } from "./analysis-run-options.js";
import { AnalysisReuse } from "./latest/analysis-reuse.js";
import { OutputOptions } from "./output-options.js";
import { Notices } from "./report/notices.js";
import { ProgressLine } from "./terminal/progress-line.js";

type Target = {
  baseDir: string;
  configFile?: string;
  /** The solution root whose configuration the project inherits. */
  parent?: ParentConfig;
  /** The project's folder in its solution, which prefixes the notices. */
  member?: string;
};

type Result = { report: Report; written: string[] };
type Output = Parameters<typeof AnalysisReuse.prepare>[3];

/** Analyses a project, unless nothing has changed since its latest analysis, prints its notices and writes its report. */
export class AnalysisRun {
  private readonly progress: ProgressLine;
  /** The files of the repository, read once for all the projects of a solution. */
  private files: Promise<ProjectFiles> | null = null;

  constructor(private readonly options: AnalysisRunOptions) {
    this.progress = new ProgressLine(options.quiet);
  }

  /** Returns the report and its files. */
  async run(target: Target): Promise<Result> {
    const { baseDir, configFile, parent, member } = target;
    const { quiet } = this.options;
    const options: AnalyzeOptions = {
      ...this.options.analyzeOptions,
      baseDir,
      ...(configFile && { configFile }),
      ...(parent && { parentConfig: parent }),
      onProgress: (event) => this.progress.show(event),
    };
    const config = ConfigResolver.load(baseDir, configFile, { ...(parent && { parent }) });
    const output: Output = {
      dir: path.resolve(baseDir, this.options.output ?? config.output.dir),
      formats: OutputOptions.formats(this.options.format, config.output.formats),
      history: OutputOptions.history(this.options.history, config.output.history),
    };
    const reuse = this.options.reuse
      ? await AnalysisReuse.prepare(await this.projectFiles(target), options, config, output)
      : null;
    const latest = this.options.force ? null : (reuse?.find() ?? null);
    const result = latest ?? (await this.analyze(options, output));

    if (latest && !quiet) {
      process.stderr.write(Notices.reused(latest.report));
    }

    process.stderr.write(Notices.security(result.report, member));

    if (quiet) {
      process.stderr.write(Notices.quiet(result.report, member));
    }

    if (!latest) {
      await reuse?.save(result.report);
    }

    return result;
  }

  private projectFiles({ baseDir, parent }: Target): Promise<ProjectFiles> {
    this.files ??= ProjectFiles.in(parent?.dir ?? baseDir);

    return this.files;
  }

  private async analyze(options: AnalyzeOptions, { dir, formats, history }: Output): Promise<Result> {
    const report = await Analyzer.analyze(options);

    this.progress.clear();

    // The output folder named by an untrusted project's configuration must stay inside it; --output is the caller's choice.
    const confined = this.options.output === undefined && !options.trustProject;
    const written = await ReportWriter.write(
      report,
      dir,
      formats,
      history,
      confined ? { confineTo: options.baseDir } : {},
    );

    return { report, written };
  }
}
