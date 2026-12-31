/** Where and how long a command runs, and where its output goes. */
export interface RunCommandOptions {
  /** Working directory: the project root. */
  cwd: string;
  /** Receives the output of the command as it is written (stdout and stderr). */
  onOutput?: (chunk: string) => void;
  /** Lines of output kept in `tail` (default 20). */
  tailLines?: number;
  /** Time after which the command and every process it started are stopped (default: no limit). */
  timeoutMs?: number;
}
