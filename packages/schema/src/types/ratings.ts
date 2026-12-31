// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { Rating } from "./rating.js";

export interface Ratings {
  reliability: Rating;
  security: Rating;
  maintainability: Rating;
}
