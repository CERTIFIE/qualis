// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ProcessPluginReference } from "./process-plugin-reference.js";

export type PluginReference =
  | string
  | {
      module: string;
      options?: Record<string, unknown>;
    }
  | ProcessPluginReference;
