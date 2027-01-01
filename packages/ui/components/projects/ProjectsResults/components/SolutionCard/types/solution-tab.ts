import type { ReactNode } from "react";

/** One sheet of the folder of a solution: the whole solution, or one of its projects. */
export interface SolutionTab {
  /** The key of the project; empty for the whole solution. */
  id: string;
  name: string;
  /** The gate of the project, `none` without an analysis; undefined for the whole solution. */
  gate?: "passed" | "failed" | "none";
  /** The coverage of the project, in percent; null without reports. */
  coverage?: number | null;
  panel: ReactNode;
}
