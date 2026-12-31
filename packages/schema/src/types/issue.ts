// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { SecondaryLocation } from "./secondary-location.js";
import type { TextRange } from "./text-range.js";

export interface Issue {
  id: string;
  ruleId: string;
  type: "bug" | "vulnerability" | "security-hotspot" | "code-smell";
  characteristic: "reliability" | "security" | "maintainability";
  severity: "blocker" | "critical" | "major" | "minor" | "info";
  message: string;
  path: string;
  range: TextRange;
  secondaryLocations?: SecondaryLocation[];
  effortMinutes: number;
  tags: string[];
  isNew: boolean;
}
