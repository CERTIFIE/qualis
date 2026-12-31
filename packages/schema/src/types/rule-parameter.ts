// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ParameterType } from "./parameter-type.js";

export interface RuleParameter {
  name: string;
  description: string;
  type: ParameterType;
  default: number | string | boolean;
}
