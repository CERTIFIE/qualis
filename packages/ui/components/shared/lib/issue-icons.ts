import type { IssueType, Severity } from "@qualis/schema";
import { Ban, Bug, ChevronDown, ChevronsUp, ChevronUp, Info, Lock, ShieldAlert, Wrench, type Icon } from "@/lib/icons";

/** The icons of the issue types and of the severities. */
export class IssueIcons {
  static readonly TYPE: Readonly<Record<IssueType, Icon>> = {
    bug: Bug,
    vulnerability: Lock,
    "security-hotspot": ShieldAlert,
    "code-smell": Wrench,
  };
  static readonly SEVERITY: Readonly<Record<Severity, Icon>> = {
    blocker: Ban,
    critical: ChevronsUp,
    major: ChevronUp,
    minor: ChevronDown,
    info: Info,
  };
}
