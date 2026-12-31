import type { ManifestNote } from "./manifest-note.js";
import type { ManifestRead } from "./manifest-read.js";

/** The manifests of a project and the notes about them. */
export interface ManifestScan {
  manifests: ManifestRead[];
  notes: ManifestNote[];
}
