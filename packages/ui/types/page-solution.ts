/** A solution, as the order of the Projects page needs it. */
export interface PageSolution {
  id: string;
  projects: string[];
  /** Latest analysis of its projects (ISO). */
  latest: string | null;
}
