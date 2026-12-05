import type { IssueType, Severity } from "@qualis/schema";
import { Ban, Bug, ChevronDown, ChevronsUp, ChevronUp, Info, Lock, ShieldAlert, Wrench, type Icon } from "@/components/icons";
import { smoothPath } from "./smooth";

export { smoothPath };

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export const TYPE_ICON: Record<IssueType, Icon> = { bug: Bug, vulnerability: Lock, "security-hotspot": ShieldAlert, "code-smell": Wrench };

export const SEVERITY_ICON: Record<Severity, Icon> = { blocker: Ban, critical: ChevronsUp, major: ChevronUp, minor: ChevronDown, info: Info };
