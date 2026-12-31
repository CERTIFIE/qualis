import type {
  DependencySourceId,
  DependencySourceStatus,
  DependencyVulnerability,
  VulnerabilitySeverity,
} from "@qualis/schema";
import type { BadgeTone } from "@/components/shared/types/badge-props";

/** How the vulnerabilities of the dependencies, and the sources that publish them, look on the screen. */
export class Advisories {
  static readonly SOURCE: Readonly<Record<DependencySourceId, string>> = { osv: "OSV", github: "GitHub", nvd: "NVD" };
  static readonly TONE: Readonly<Record<VulnerabilitySeverity | "malicious", BadgeTone>> = {
    malicious: "fail",
    critical: "fail",
    high: "fail",
    medium: "warn",
    low: "faint",
    unknown: "faint",
  };

  /** The page that describes a vulnerability. */
  static link({ references, id }: DependencyVulnerability): string {
    return references[0] ?? `https://osv.dev/vulnerability/${encodeURIComponent(id)}`;
  }

  /** A source did not answer for every package, or not with today's data. */
  static isIncomplete(this: void, { status, staleSince }: DependencySourceStatus): boolean {
    return status === "partial" || status === "failed" || Boolean(staleSince);
  }
}
