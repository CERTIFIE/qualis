import type { ProjectView } from "@/lib/projects/project-view";
import type { SolutionView } from "@/lib/projects/solution-view";
import type { SolutionMetrics } from "./solution-metrics";

/** What the page of a solution shows. */
export interface SolutionViewProps {
  solution: SolutionView;
  projects: ProjectView[];
  metrics: SolutionMetrics;
}
