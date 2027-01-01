/** A folder of `.qualis/evidence/`, as `qualis evidence` writes it: the document and the data it comes from. */
export interface EvidenceEntry {
  /** Name of the folder: the start of the fingerprint of the data. */
  id: string;
  /** Absolute path of the folder. */
  folder: string;
  hasPage: boolean;
  hasPdf: boolean;
}
