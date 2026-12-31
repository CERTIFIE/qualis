// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DependencySourceId } from "./dependency-source-id.js";

export interface AnalysisParameters {
  ratings: {
    developmentCostMinutesPerLine: number;
    /**
     * @minItems 4
     * @maxItems 4
     */
    maintainabilityThresholds: number[];
  };
  duplication: {
    enabled: boolean;
    minTokens: number;
    minLines: number;
  };
  coverage: {
    missingFiles: "uncovered" | "ignore";
  };
  /**
   * Settings of the dependency check. Its findings also depend on the day of the query: the advisory databases change, so the same commit can get other findings later (see dependencies.sources for cached answers).
   */
  dependencies?: {
    sources: DependencySourceId[];
    offline: boolean;
    privatePackages: "skip" | "check";
    skipPaths: string[];
    /**
     * Vulnerability ids accepted with dependencies.ignore.
     */
    ignored: string[];
  };
}
