// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface FileCoverage {
  coveredLines: number[];
  uncoveredLines: number[];
  partialLines: {
    line: number;
    covered: number;
    total: number;
  }[];
  notInReports?: boolean;
}
