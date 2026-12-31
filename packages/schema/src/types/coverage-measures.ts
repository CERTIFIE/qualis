// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface CoverageMeasures {
  linesToCover: number;
  coveredLines: number;
  uncoveredLines: number;
  conditionsToCover: number;
  coveredConditions: number;
  uncoveredConditions: number;
  lineCoverage: number | null;
  branchCoverage: number | null;
  coverage: number | null;
}
