import type { AnalysisSummary } from "./analysis-summary";
import type { EvidenceEntry } from "./evidence-entry";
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
  /** Its compliance evidence, in no order. */
  evidence: EvidenceEntry[];
  diagnostics: StoreDiagnostic[];
}
