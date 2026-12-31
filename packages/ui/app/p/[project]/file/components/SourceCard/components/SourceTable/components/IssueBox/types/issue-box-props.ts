import type { Issue } from "@qualis/schema";

/** Props of IssueBox. */
export interface IssueBoxProps {
  issue: Issue;
  href: string;
  isSelected: boolean;
}
