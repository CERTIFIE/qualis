// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { PluginFile } from "./plugin-file.js";

export interface PrepareParams {
  baseDir: string;
  files: PluginFile[];
  options: Record<string, unknown>;
  rules?: {
    id: string;
    params: {
      [k: string]: number | string | boolean;
    };
  }[];
}
