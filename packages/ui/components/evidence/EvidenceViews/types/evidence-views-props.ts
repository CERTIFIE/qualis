import type { EvidenceView } from "@/lib/projects/evidence-view";

/** Props of EvidenceViews. */
export interface EvidenceViewsProps {
  /** Newest first. */
  evidence: readonly EvidenceView[];
  /** How many more there are whose report cannot be read. */
  unreadable: number;
}
