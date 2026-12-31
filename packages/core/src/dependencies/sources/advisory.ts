/** The advisory databases. */
export type SourceId = "osv" | "github" | "nvd";

export type AdvisorySeverity = "critical" | "high" | "medium" | "low";

/** A CVSS score: its version, base score and vector. */
export type Cvss = { version: string; score?: number; vector?: string };

/** One advisory of one source about one package version, in a common shape. */
export interface Advisory {
  source: SourceId;
  id: string;
  aliases: string[];
  summary?: string;
  severity?: AdvisorySeverity;
  cvss?: Cvss;
  /** Affected versions of the package, as text. */
  affected?: string;
  /** First version that fixes the package; null: no fixed version exists; absent: unknown. */
  fixed?: string | null;
  url?: string;
  references: string[];
  cwes?: string[];
  published?: string;
  /** Malicious package (OSV `MAL-` entries), not a vulnerability in a legitimate one. */
  malicious?: boolean;
}
