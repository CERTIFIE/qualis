import type { ProjectView } from "@/lib/projects/project-view";
import type { SolutionView } from "@/lib/projects/solution-view";

/** Props of MemberPanel. */
export interface MemberPanelProps {
  solution: SolutionView;
  project: ProjectView;
  /** Its place among the projects of the solution, from 1, and how many they are. */
  place: number;
  count: number;
}
