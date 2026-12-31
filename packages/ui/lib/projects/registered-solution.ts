/** A group of projects: a folder analysed as a solution (its `.qualis/solution.json`). */
export interface RegisteredSolution {
  id: string;
  name: string;
  /** Folder of the solution analysis. */
  folder: string;
  /** Keys of its projects; a project belongs to at most one solution. */
  projects: string[];
}
