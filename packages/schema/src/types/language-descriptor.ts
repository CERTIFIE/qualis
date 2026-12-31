// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface LanguageDescriptor {
  id: string;
  name: string;
  /**
   * @minItems 1
   */
  extensions: string[];
}
