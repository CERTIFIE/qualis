// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { QualityGateConditionResult } from "./quality-gate-condition-result.js";

export interface QualityGateResult {
  name: string;
  status: "passed" | "failed";
  conditions: QualityGateConditionResult[];
}
