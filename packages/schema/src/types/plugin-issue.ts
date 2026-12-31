// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { SecondaryLocation } from "./secondary-location.js";
import type { TextRange } from "./text-range.js";

export interface PluginIssue {
  ruleId: string;
  message: string;
  range: TextRange;
  secondaryLocations?: SecondaryLocation[];
  effortMinutes?: number;
}
