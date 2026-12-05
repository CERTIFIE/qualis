// Options and results of the dependency check.
import os from "node:os";
import path from "node:path";
import type { DependencyReport, DependencySourceId, DependencyVulnerability, Severity } from "@qualis/schema";

export const DEPENDENCY_RULE_ID = "dependencies:vulnerable-dependency";

export const ALL_SOURCES: DependencySourceId[] = ["osv", "github", "nvd"];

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

/** Default cache folder: `$XDG_CACHE_HOME`, `%LOCALAPPDATA%` or `~/.cache`, then `qualis/advisories`. */
export function defaultCacheDir(): string {
  const base = process.env["XDG_CACHE_HOME"] || (process.platform === "win32" && process.env["LOCALAPPDATA"]) || path.join(os.homedir(), ".cache");

  return path.join(base, "qualis", "advisories");
}

export interface DependencyNote {
  level: "error" | "warning" | "info";
  message: string;
  path?: string;
}

/** An issue to raise on a manifest line. */
export interface DependencyIssue {
  path: string;
  line: number;
  severity: Severity;
  message: string;
  /** Stable identity: rule, manifest, package, version and vulnerability. */
  key: string;
  vulnerability: DependencyVulnerability;
}

export interface DependencyCheck {
  report: DependencyReport;
  issues: DependencyIssue[];
  notes: DependencyNote[];
  /** Package versions that no source checked: their vulnerabilities are unknown. */
  unchecked: number;
  /** Why they were not checked, in words (empty when all were). */
  uncheckedReason: string;
}
