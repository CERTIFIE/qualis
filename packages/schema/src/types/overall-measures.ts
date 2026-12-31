// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { CoverageMeasures } from "./coverage-measures.js";
import type { DuplicationMeasures } from "./duplication-measures.js";
import type { FunctionRef } from "./function-ref.js";
import type { FunctionStatistics } from "./function-statistics.js";
import type { IssueCounts } from "./issue-counts.js";
import type { Ratings } from "./ratings.js";
import type { TestMeasures } from "./test-measures.js";

export interface OverallMeasures {
  files: number;
  lines: number;
  ncloc: number;
  commentLines: number;
  commentLinesDensity: number;
  functions: number;
  classes: number;
  statements: number;
  complexity: number;
  cognitiveComplexity: number;
  issues: IssueCounts;
  ratings: Ratings;
  technicalDebtMinutes: number;
  debtRatio: number;
  duplication: DuplicationMeasures;
  coverage: null | CoverageMeasures;
  tests: null | TestMeasures;
  complexityDensity: number;
  hotspots: {
    /**
     * @maxItems 10
     */
    complexity: FunctionRef[];
    /**
     * @maxItems 10
     */
    cognitiveComplexity: {
      path: string;
      name: string;
      startLine: number;
      value: number;
    }[];
    /**
     * @maxItems 10
     */
    maintainabilityIndex: {
      path: string;
      name: string;
      startLine: number;
      value: number;
    }[];
  };
  halstead: null | {
    volume: number;
    effort: number;
    deliveredBugs: number;
  };
  functionStats: FunctionStatistics;
  /**
   * Size of the test code, which the other measures leave out.
   */
  testCode?: {
    files: number;
    lines: number;
    ncloc: number;
  };
  /**
   * Files that a plugin claimed but could not analyse (its analysis failed): they are missing from every other measure. Each one is an error in diagnostics, with its path.
   */
  failedFiles?: number;
  /**
   * Package versions that no advisory source could check (sources unreachable, offline without cache): their vulnerabilities are unknown. Null when the dependency check is disabled.
   */
  uncheckedDependencies?: number | null;
}
