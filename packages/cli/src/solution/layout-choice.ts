/** How a folder with several projects is analysed, as answered or given on the command line. */
export interface LayoutChoice {
  as: "project" | "solution";
  /** Name of the solution. */
  name?: string;
  /** Member folders or globs. */
  projects?: string[];
}
