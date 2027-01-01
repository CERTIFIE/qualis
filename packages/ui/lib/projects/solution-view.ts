import type { RegisteredSolution } from "./registered-solution";

/** A solution, as the Projects page shows it. */
export interface SolutionView extends RegisteredSolution {
  /** Latest analysis among its projects. */
  latest: string | null;
  /** How much compliance evidence its projects have. */
  evidence: number;
}
