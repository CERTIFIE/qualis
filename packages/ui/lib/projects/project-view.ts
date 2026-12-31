import type { AnalysisSummary } from "./analysis-summary";
import type { StoreDiagnostic } from "./store-diagnostic";

/** A project with its analyses. */
export interface ProjectView {
  key: string;
  name: string;
  /** The solution the project belongs to, if any. */
  solution: { id: string; name: string } | null;
  folder: string;
  /** Newest first. */
  analyses: AnalysisSummary[];
  diagnostics: StoreDiagnostic[];
}
