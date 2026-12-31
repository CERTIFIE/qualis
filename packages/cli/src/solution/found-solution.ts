import type { SolutionIndex } from "@qualis/schema";

/** A solution that was analysed, as `validate` and `result` read it. */
export interface FoundSolution {
  /** The solution's root folder. */
  dir: string;
  /** Its `solution.json`. */
  file: string;
  index: SolutionIndex;
  /** Each member's latest report (absolute), as the index lists it or in the member's `.qualis/`. */
  members: { path: string; name: string; report: string }[];
}
