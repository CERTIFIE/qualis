// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { HalsteadMeasures } from "./halstead-measures.js";
import type { TextRange } from "./text-range.js";

export interface FunctionReport {
  name: string;
  kind: "function" | "method" | "constructor" | "accessor" | "lambda" | "local-function";
  range: TextRange;
  ncloc: number;
  parameters: number;
  complexity: number;
  cognitiveComplexity: number;
  maxNestingDepth: number;
  halstead: null | HalsteadMeasures;
  maintainabilityIndex: number | null;
}
