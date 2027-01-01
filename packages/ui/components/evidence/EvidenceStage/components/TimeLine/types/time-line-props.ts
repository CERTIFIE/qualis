import type { EvidenceView } from "@/lib/projects/evidence-view";

/** Props of TimeLine. */
export interface TimeLineProps {
  /** Newest first. */
  evidence: readonly EvidenceView[];
  /** Which one is in front. */
  place: number;
  flyTo: (place: number) => void;
}
