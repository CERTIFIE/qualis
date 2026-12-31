import type { IssuesView } from "@/lib/issues-view";
import type { LoadedProject } from "./loaded-project";

/** What the page of the issues of a project shows. */
export interface IssuesPageProps {
  view: IssuesView;
  loaded: LoadedProject;
}
