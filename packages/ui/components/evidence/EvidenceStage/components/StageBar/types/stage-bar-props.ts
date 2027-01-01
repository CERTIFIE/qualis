import type { EvidenceView } from "@/lib/projects/evidence-view";
import type { Flight } from "../../../lib/flight";

/** Props of StageBar. */
export interface StageBarProps {
  /** The one in front. */
  evidence: EvidenceView;
  count: number;
  flight: Flight;
  flyTo: (place: number) => void;
}
