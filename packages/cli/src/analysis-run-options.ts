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
  /** Whether the latest analysis can stand for a new one, and is remembered for the next time: not in CI. */
  reuse: boolean;
  /** `--force`: a new analysis even when nothing has changed. */
  force: boolean;
}
