// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { CoverageMeasures } from "./coverage-measures.js";
import type { IssueCounts } from "./issue-counts.js";
import type { Ratings } from "./ratings.js";

export interface NewCodeMeasures {
  lines: number;
  ncloc: number;
  issues: IssueCounts;
  ratings: Ratings;
  technicalDebtMinutes: number;
  debtRatio: number;
  duplicatedLines: number;
  duplicatedLinesDensity: number;
  coverage: null | CoverageMeasures;
}
