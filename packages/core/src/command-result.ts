/** How a command of the analysed project ended. */
export interface CommandResult {
  command: string;
  /** Exit code, or null when the command could not start, was ended by a signal or ran out of time. */
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  /** Set when the command could not start or ran out of time. */
  error?: string;
  durationMs: number;
  /** The last lines the command wrote (stdout and stderr), for diagnostics. */
  tail: string[];
}
