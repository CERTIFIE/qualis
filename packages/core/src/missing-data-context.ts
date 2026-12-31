import type { TestRunnerHint } from "./test-runner-hint.js";

/** What the analysis knows about the project's tests when a report is missing. */
export interface MissingDataContext {
  runner: TestRunnerHint | null;
  /** Test source files found (`tests.sources`). */
  testFiles: number;
  /** `tests.run` commands skipped because the project is not trusted. */
  skippedCommands: string[];
  /** `tests.run` commands that ran. */
  ranCommands: string[];
  /** Those of them that failed or exited with an error. */
  failedCommands: string[];
}
