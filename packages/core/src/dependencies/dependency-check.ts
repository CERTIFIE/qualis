import type { DependencyReport } from "@qualis/schema";
import type { DependencyIssue } from "./dependency-issue.js";
import type { DependencyNote } from "./dependency-note.js";

/** What the dependency check found. */
export interface DependencyCheck {
  report: DependencyReport;
  issues: DependencyIssue[];
  notes: DependencyNote[];
  /** Package versions that no source checked: their vulnerabilities are unknown. */
  unchecked: number;
  /** Why they were not checked, in words (empty when all were). */
  uncheckedReason: string;
}
