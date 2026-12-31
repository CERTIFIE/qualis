// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DuplicationOccurrence } from "./duplication-occurrence.js";

export interface DuplicationGroup {
  id: string;
  tokens: number;
  /**
   * @minItems 2
   */
  occurrences: DuplicationOccurrence[];
}
