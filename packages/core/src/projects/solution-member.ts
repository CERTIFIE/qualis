/** A project of a solution. */
export interface SolutionMember {
  /** Relative to the root, forward slashes. */
  path: string;
  absolutePath: string;
  /** From its manifest, or the folder name (the analysis may name it otherwise from its configuration). */
  name: string;
}
