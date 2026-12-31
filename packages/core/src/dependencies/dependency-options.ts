import type { DependencySourceId } from "@qualis/schema";

/** The `dependencies` settings of the configuration, with their defaults applied. */
export interface DependencyOptions {
  enabled: boolean;
  sources: DependencySourceId[];
  offline: boolean;
  cacheDir: string | null;
  cacheHours: number;
  timeoutSeconds: number;
  exclude: string[];
  ignore: { id: string; reason: string; package?: string; until?: string }[];
  /**
   * Packages served by a private registry (a `resolved` URL of the lockfile, or the registry of `.npmrc` /
   * `.yarnrc.yml` for their scope): `skip` (default) never sends their names to the advisory databases.
   */
  privatePackages: "skip" | "check";
  /** Folders whose manifests are not checked (globs): test fixtures, examples, docs by default. */
  skipPaths: string[];
}
