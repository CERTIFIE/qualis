import type { Ecosystem, LockedPackage } from "../locked-package.js";

/** A manifest of the project and the packages read from it. */
export interface ManifestRead {
  path: string;
  ecosystem: Ecosystem;
  /** What the manifest is, for the notes and the report (`npm lockfile`, `.NET project file`). */
  kind: string;
  packages: LockedPackage[];
}
