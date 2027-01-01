import type { EvidenceEntry } from "./evidence-entry";

/** A compliance evidence as the page that goes through them in time shows it. */
export interface EvidenceView extends Omit<EvidenceEntry, "folder"> {
  /** Key of the project in the addresses. */
  project: string;
  name: string;
  /** When the analysis it is about finished (ISO). */
  finishedAt: string;
  revision: string | null;
  gate: "passed" | "failed";
}
