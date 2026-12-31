import path from "node:path";
import { Analyzer, ConfigResolver, ReportWriter, type ParentConfig } from "@qualis/core";
import type { Report } from "@qualis/schema";
import type { AnalysisRunOptions } from "./analysis-run-options.js";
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

/** Analyses a project, prints its notices and writes its report. */
export class AnalysisRun {
  private readonly progress: ProgressLine;

  constructor(private readonly options: AnalysisRunOptions) {
    this.progress = new ProgressLine(options.quiet);
  }

  /** Returns the report and the files written. */
  async run(target: Target): Promise<{ report: Report; written: string[] }> {
    const { baseDir, configFile, parent, member } = target;
    const { analyzeOptions, quiet, output } = this.options;
    const report = await this.analyze(target);

    process.stderr.write(Notices.security(report, member));

    if (quiet) {
      process.stderr.write(Notices.quiet(report, member));
    }

    const config = ConfigResolver.load(baseDir, configFile, { ...(parent && { parent }) });
    const formats = OutputOptions.formats(this.options.format, config.output.formats);
    const history = OutputOptions.history(this.options.history, config.output.history);
    // The output folder named by an untrusted project's configuration must stay inside it; --output is the caller's choice.
    const confined = output === undefined && !analyzeOptions.trustProject;
    const written = await ReportWriter.write(
      report,
      path.resolve(baseDir, output ?? config.output.dir),
      formats,
      history,
      confined ? { confineTo: baseDir } : {},
    );

    return { report, written };
  }

  private async analyze({ baseDir, configFile, parent }: Target): Promise<Report> {
    const report = await Analyzer.analyze({
      ...this.options.analyzeOptions,
      baseDir,
      ...(configFile && { configFile }),
      ...(parent && { parentConfig: parent }),
      onProgress: (event) => this.progress.show(event),
    });

    this.progress.clear();

    return report;
  }
}
