import type { Issue } from "@qualis/schema";
import { Vocabulary } from "./vocabulary";

export type IssueSort = "file" | "severity" | "effort";

/** The orders of the issue list. */
export class IssueOrder {
  private static readonly BY: Readonly<Record<IssueSort, (a: Issue, b: Issue) => number>> = {
    file: () => 0,
    severity: (a, b) => Vocabulary.SEVERITIES.indexOf(a.severity) - Vocabulary.SEVERITIES.indexOf(b.severity),
    effort: (a, b) => b.effortMinutes - a.effortMinutes,
  };

  /** The issues in an order; those that are equal in it by file and line. */
  static sort(issues: readonly Issue[], sort: IssueSort): Issue[] {
    const compare = IssueOrder.BY[sort];

    return [...issues].sort(
      (a, b) => compare(a, b) || a.path.localeCompare(b.path) || a.range.startLine - b.range.startLine,
    );
  }
}
