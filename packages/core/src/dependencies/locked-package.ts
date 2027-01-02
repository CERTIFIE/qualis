/** Package ecosystems, named as OSV names them. */
export type Ecosystem = "npm" | "NuGet" | "RubyGems";

/** A package at an exact version, as a manifest of the project declares or locks it. */
export interface LockedPackage {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  /** Manifest the version was read from, relative to the project root. */
  manifest: string;
  /** Line of the package in the manifest (1 when unknown). */
  line: number;
  /** True for a dependency the project declares itself, false for a transitive one; absent when unknown. */
  direct?: boolean;
  /** True for a development-only dependency; absent when unknown. */
  dev?: boolean;
  /** Host of the registry the package comes from, when it is not a public one: a private package. */
  registry?: string;
}
