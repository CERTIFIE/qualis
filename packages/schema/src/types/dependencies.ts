// Dependency analysis: sources, manifests and vulnerabilities.

export type DependencySourceId = "osv" | "github" | "nvd";

export type VulnerabilitySeverity = "critical" | "high" | "medium" | "low" | "unknown";

/** How an advisory database answered. Anything but `ok` and `disabled` is also a warning diagnostic. */
export interface DependencySourceStatus {
  id: DependencySourceId;
  name: string;
  /**
   * `ok`: every package (for NVD: every CVE) was checked; `partial`: some were not; `failed`: none was;
   * `disabled`: not consulted because of the configuration.
   */
  status: "ok" | "partial" | "failed" | "disabled";
  /** Packages (for NVD: CVEs) checked, from the network or from the cache. */
  checked: number;
  total: number;
  /** Answers taken from the local cache. */
  fromCache: number;
  /** Oldest cached answer used past its lifetime because the source could not be reached (ISO date). */
  staleSince?: string;
  /** True when a token or API key was used. */
  authenticated?: boolean;
  message?: string;
}

export interface DependencyManifest {
  /** Relative to the project root, forward slashes. */
  path: string;
  ecosystem: "npm" | "NuGet";
  /** e.g. `npm lockfile`, `NuGet lockfile`, `.NET project file`. */
  kind: string;
  packages: number;
}

/** A known vulnerability of a package version, merged across the sources by its aliases. */
export interface DependencyVulnerability {
  /** Preferred id: the CVE when there is one, otherwise the GHSA or OSV id. */
  id: string;
  /** Every id of the vulnerability in the sources (CVE, GHSA, OSV ids), `id` included. */
  aliases: string[];
  ecosystem: "npm" | "NuGet";
  package: string;
  version: string;
  /** Where the version is declared. */
  locations: { path: string; line: number }[];
  /** True for a dependency the project declares itself, false for a transitive one; absent when unknown. */
  direct?: boolean;
  dev?: boolean;
  severity: VulnerabilitySeverity;
  cvss?: { version: string; score?: number; vector?: string; source: DependencySourceId };
  summary: string;
  /** Affected versions, as the source writes them. */
  affectedVersions?: string;
  /** First version that fixes it; null when no fixed version exists; absent when unknown. */
  fixedVersion?: string | null;
  /** Sources that report it (NVD: that confirm the CVE). */
  sources: DependencySourceId[];
  /** NVD status of the CVE (e.g. `Analyzed`, `Rejected`), when NVD was asked. */
  nvdStatus?: string;
  cwes?: string[];
  published?: string;
  /** Malicious package rather than a vulnerability. */
  malicious?: boolean;
  references: string[];
  /** Accepted in the configuration (`dependencies.ignore`): listed, but no issue. */
  ignored?: { reason: string; until?: string };
}

export interface DependencyReport {
  manifests: DependencyManifest[];
  /** Distinct package versions found. */
  packages: number;
  sources: DependencySourceStatus[];
  vulnerabilities: DependencyVulnerability[];
}
