import type { Issue } from "@qualis/schema";
import type { LoadedProject } from "@/types/loaded-project";

/** Props of IssueDetail. */
export interface IssueDetailProps {
  loaded: LoadedProject;
  issue: Issue;
  /** The page without these details. */
  closeHref: string;
}
