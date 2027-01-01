// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { EnvironmentReference } from "./environment-reference.js";

export interface EnvironmentVariable {
  name: string;
  /**
   * True when every place that reads it gives a value to use when it is not set.
   */
  hasDefault: boolean;
  /**
   * True when the new code adds it: nothing named it at the new code reference.
   */
  isNew: boolean;
  /**
   * @minItems 1
   */
  references: EnvironmentReference[];
}
