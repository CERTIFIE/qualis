// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface TestRunnerSuggestion {
  name: string;
  /**
   * Run in the project folder.
   */
  command: string;
  reports: string[];
  note?: string;
}
