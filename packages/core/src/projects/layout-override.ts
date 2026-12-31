/** How the command line says to analyse a folder. */
export interface LayoutOverride {
  as?: "project" | "solution";
  /** Member folders or globs; implies `as: "solution"`. */
  projects?: string[];
}
