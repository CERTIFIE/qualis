// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface PluginFile {
  /**
   * Path relative to the project root, forward slashes.
   */
  path: string;
  absolutePath: string;
  language: string;
}
