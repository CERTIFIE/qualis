import type { ProjectView } from "./project-view";
import type { SolutionView } from "./solution-view";

/** What was on disk at the last scan. */
export interface Snapshot {
  projects: ProjectView[];
  solutions: SolutionView[];
  scannedAt: number;
}
