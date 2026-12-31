// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface ProcessPluginReference {
  command: string;
  args?: string[];
  cwd?: string;
  env?: {
    [k: string]: string;
  };
  options?: Record<string, unknown>;
}
