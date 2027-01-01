import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** Finds one kind of sensitive data in a file. */
export interface SensitiveDetector {
  find(file: SensitiveFile): SensitiveFinding[];
}
