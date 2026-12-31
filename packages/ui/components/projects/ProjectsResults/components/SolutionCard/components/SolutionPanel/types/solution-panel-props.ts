import type { ProjectView } from "@/lib/projects/project-view";
import type { SolutionView } from "@/lib/projects/solution-view";
import type { SolutionMetrics } from "@/types/solution-metrics";

/** Props of SolutionPanel. */
export interface SolutionPanelProps {
  solution: SolutionView;
  members: ProjectView[];
  metrics: SolutionMetrics;
}
