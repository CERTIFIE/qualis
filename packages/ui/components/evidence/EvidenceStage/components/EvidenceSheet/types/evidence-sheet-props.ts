import type { EvidenceView } from "@/lib/projects/evidence-view";

/** Props of EvidenceSheet. */
export interface EvidenceSheetProps {
  evidence: EvidenceView;
  /** 0 in front, more behind, less when it has flown past. */
  depth: number;
  onChoose: () => void;
}
