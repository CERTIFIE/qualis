import type { DependencyVulnerability, Severity } from "@qualis/schema";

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
