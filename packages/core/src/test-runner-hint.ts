/** A test runner found in a project, with the command that makes it write a report Qualis reads. */
export interface TestRunnerHint {
  /** Display name, e.g. `Vitest` or `dotnet test`. */
  runner: string;
  /** Shell command, run in the project folder, that runs the tests and writes a JUnit XML or TRX report. */
  command: string;
  /** Glob patterns (relative to the project folder) that match the report the command writes. */
  reports: string[];
  /** What else the command needs, e.g. a reporter package to install. */
  note?: string;
  /** Arguments that add a coverage report to `command`, and the report they write. */
  coverage?: { args: string; reports: string[] };
}
