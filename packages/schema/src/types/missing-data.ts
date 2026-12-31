// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { TestRunnerSuggestion } from "./test-runner-suggestion.js";

export interface MissingData {
  reason: "not-configured" | "no-match" | "not-trusted" | "command-failed" | "unmatched-files" | "no-test-code";
  message: string;
  /**
   * What to do to get the data.
   */
  fix?: string;
  /**
   * The report patterns that were searched.
   */
  patterns?: string[];
  /**
   * Test source files found in the project.
   */
  testFiles?: number;
  runner?: TestRunnerSuggestion;
}
