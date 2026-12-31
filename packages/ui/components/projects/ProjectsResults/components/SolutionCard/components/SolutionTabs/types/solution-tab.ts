import type { ReactNode } from "react";

/** A tab of the card of a solution, with what it shows. */
export interface SolutionTab {
  /** The key of the project; empty for the whole solution. */
  id: string;
  name: string;
  /** The gate of the project, `none` without an analysis; undefined for the whole solution. */
  gate?: "passed" | "failed" | "none";
  panel: ReactNode;
}
