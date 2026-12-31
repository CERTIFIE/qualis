// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { TextRange } from "./text-range.js";

export interface SecondaryLocation {
  range: TextRange;
  message?: string;
}
