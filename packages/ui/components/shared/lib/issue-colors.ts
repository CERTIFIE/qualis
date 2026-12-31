import type { IssueType, Severity } from "@qualis/schema";

/** The colours of the types and of the severities of the issues. */
export class IssueColors {
  static readonly TYPE: Readonly<Record<IssueType, string>> = {
    bug: "text-bug",
    vulnerability: "text-vulnerability",
    "security-hotspot": "text-warning",
    "code-smell": "text-smell",
  };
  static readonly TYPE_BADGE: Readonly<Record<IssueType, string>> = {
    bug: "border-bug/45 text-bug",
    vulnerability: "border-vulnerability/45 text-vulnerability",
    "security-hotspot": "border-warning/45 text-warning",
    "code-smell": "border-line-strong text-muted",
  };
  /** The left edge of an issue between the lines of the source. */
  static readonly TYPE_EDGE: Readonly<Record<IssueType, string>> = {
    bug: "border-l-bug",
    vulnerability: "border-l-danger",
    "security-hotspot": "border-l-warning",
    "code-smell": "border-l-dup",
  };
  static readonly SEVERITY: Readonly<Record<Severity, string>> = {
    blocker: "text-blocker",
    critical: "text-danger",
    major: "text-major",
    minor: "text-muted",
    info: "text-faint",
  };
}
