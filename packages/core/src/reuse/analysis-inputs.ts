import type { AnalyzeOptions } from "../analyze-options.js";
import { Analyzer } from "../analyzer.js";
import type { ResolvedConfig } from "../config/resolved-config.js";
import { GitRepository } from "../git/git-repository.js";
import { NewCodeDetector } from "../git/new-code-detector.js";
import { FileDigest } from "./file-digest.js";
import { InstalledCode } from "./installed-code.js";
import type { ProjectFiles } from "./project-files.js";

/**
 * Everything the result of an analysis depends on, as digests: when they are the same as those of an earlier analysis,
 * a new one would find the same. Time is not part of them: see `ReusableReport`.
 */
export class AnalysisInputs {
  private constructor(
    private readonly files: ProjectFiles,
    private readonly options: AnalyzeOptions,
    readonly config: ResolvedConfig,
    /** The code, the commit and the new code reference, the configuration, the options, Qualis and its plugins. */
    readonly sources: string,
    /** What tools write: the reports, the generated code, the installed packages. */
    readonly produced: string,
  ) {}

  /** `outputDir` is where the results go, which are not read; `extra` is what else the caller wants unchanged. */
  static async read(
    files: ProjectFiles,
    options: AnalyzeOptions,
    outputDir: string,
    extra: unknown,
  ): Promise<AnalysisInputs> {
    const { config } = Analyzer.resolveConfiguration(options);
    const { baseDir } = config;
    const env = ["QUALIS_GITHUB_TOKEN", "GITHUB_TOKEN", "GH_TOKEN", "NVD_API_KEY"].filter((v) => process.env[v]);
    const sources = FileDigest.ofText(
      JSON.stringify([
        config,
        options.overrides,
        Boolean(options.trustProject),
        Boolean(options.strictPlugins),
        outputDir,
        extra,
        env,
        await GitRepository.vcsInfo(baseDir),
        await NewCodeDetector.detect(baseDir, config.newCodeReference),
        await InstalledCode.digest(config, options.resolvePluginsFrom ?? []),
        await files.sources(config, outputDir),
      ]),
    );

    return new AnalysisInputs(
      files,
      options,
      config,
      sources,
      await files.produced(config, Boolean(options.trustProject)),
    );
  }

  /**
   * What tools have written once the analysis that started from these inputs ended; null when it changed meanwhile and
   * the analysis itself did not run the commands that write it: then nobody knows what the analysis read.
   */
  async producedAfter(): Promise<string | null> {
    const { config, options } = this;
    const after = await this.files.produced(config, Boolean(options.trustProject));
    const ranCommands =
      config.testCommands.length > 0 && (options.overrides?.testCommands !== undefined || options.trustProject);

    return after === this.produced || ranCommands ? after : null;
  }
}
