import type { AnalysisSummary } from "./analysis-summary";
import type { StoreDiagnostic } from "./store-diagnostic";

/** What is known of a report file, valid while its modification time and size stay the same. */
export interface CachedFile {
  mtimeMs: number;
  size: number;
  /** The analysis, or why it cannot be read. */
  content: AnalysisSummary | Omit<StoreDiagnostic, "file">;
}
