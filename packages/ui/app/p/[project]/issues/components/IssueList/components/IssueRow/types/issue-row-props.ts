import type { Issue } from "@qualis/schema";
import type { IssuesView } from "@/lib/issues-view";

/** Props of IssueRow. */
export interface IssueRowProps {
  view: IssuesView;
  issue: Issue;
  /** Opens the issue beside the list, instead of in its file. */
  isBeside?: boolean;
  /** Says which file it is in, when the list does not. */
  withPath?: boolean;
}
