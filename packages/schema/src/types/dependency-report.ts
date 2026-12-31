// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DependencyManifest } from "./dependency-manifest.js";
import type { DependencySourceStatus } from "./dependency-source-status.js";
import type { DependencyVulnerability } from "./dependency-vulnerability.js";

export interface DependencyReport {
  manifests: DependencyManifest[];
  /**
   * Distinct package versions found.
   */
  packages: number;
  /**
   * Packages of private registries, by name: they were not sent to the advisory databases and are not checked.
   */
  privatePackages?: number;
  /**
   * Packages left out by `dependencies.exclude`, by name: they are not checked.
   */
  excludedPackages?: number;
  sources: DependencySourceStatus[];
  vulnerabilities: DependencyVulnerability[];
}
