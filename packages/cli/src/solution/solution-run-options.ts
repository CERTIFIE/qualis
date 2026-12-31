import type { LayoutPlan, ParentConfig } from "@qualis/core";
import type { AnalysisRunOptions } from "../analysis-run-options.js";

/** The analysis of a solution: its members and the options of the command line. */
export interface SolutionRunOptions extends AnalysisRunOptions {
  plan: Extract<LayoutPlan, { kind: "solution" }>;
  parent: ParentConfig;
  /** Whether to print every issue. */
  issues: boolean;
  noFail: boolean;
}
