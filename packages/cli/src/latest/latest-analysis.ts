/** What is remembered of the latest analysis of a project, to know whether a new one would find the same. */
export interface LatestAnalysis {
  /** The digests of what it read (`AnalysisInputs`). */
  sources: string;
  produced: string;
  /** The fingerprint of its report: one that was changed or replaced is not shown in its place. */
  report: string;
}
