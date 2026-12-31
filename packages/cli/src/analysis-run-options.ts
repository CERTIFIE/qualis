import type { AnalyzeOptions } from "@qualis/core";

/** The options of `analyze` that hold for every project it analyses. */
export interface AnalysisRunOptions {
  /** Passed to the analysis of each project. */
  analyzeOptions: Omit<AnalyzeOptions, "baseDir" | "configFile" | "parentConfig" | "onProgress">;
  /** `--format`, `--output` and `--history`: they win over the project's configuration. */
  format?: string;
  output?: string;
  history?: string;
  quiet: boolean;
}
