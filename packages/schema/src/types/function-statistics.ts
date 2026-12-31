// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ComplexityDistribution } from "./complexity-distribution.js";
import type { MaintainabilityDistribution } from "./maintainability-distribution.js";

export interface FunctionStatistics {
  count: number;
  averageComplexity: number;
  maxComplexity: number;
  averageCognitiveComplexity: number;
  maxCognitiveComplexity: number;
  averageNcloc: number;
  averageParameters: number;
  maxNestingDepth: number;
  complexityDistribution: ComplexityDistribution;
  averageMaintainabilityIndex: number | null;
  minMaintainabilityIndex: number | null;
  maintainabilityDistribution: null | MaintainabilityDistribution;
}
