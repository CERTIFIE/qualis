import type { SolutionView } from "@/lib/projects/solution-view";
import type { SolutionMetrics } from "@/types/solution-metrics";

/** Props of SolutionHeader. */
export interface SolutionHeaderProps {
  solution: SolutionView;
  metrics: SolutionMetrics;
  active?: "overview" | "evidence";
}
