/** The quality gates of a solution's projects; a solution has no gate of its own. */
export interface GateSummary {
  /** Projects with an analysis. */
  analysed: number;
  passed: number;
  failed: Array<{ key: string; name: string }>;
  status: "none" | "passed" | "failed";
}
