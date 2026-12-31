import type { Issue } from "@qualis/schema";

/** Props of RuleIssues: the first issues of a rule, the link to all of them and to the file of each. */
export interface RuleIssuesProps {
  issues: Issue[];
  issuesHref: string;
  issueHref: (issue: Issue) => string;
}
