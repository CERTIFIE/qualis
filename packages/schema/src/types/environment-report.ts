// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { EnvironmentReference } from "./environment-reference.js";
import type { EnvironmentVariable } from "./environment-variable.js";

export interface EnvironmentReport {
  /**
   * Sorted by name.
   */
  variables: EnvironmentVariable[];
  /**
   * Places that read variables without writing their name: a computed name, or the whole environment.
   */
  unnamedReads: EnvironmentReference[];
}
