import { spawn } from "node:child_process";

export interface CommandResult {
  command: string;
  /** Exit code, or null when the command could not start or was ended by a signal. */
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  /** Set when the command could not start. */
  error?: string;
  durationMs: number;
  /** The last lines the command wrote (stdout and stderr), for diagnostics. */
  tail: string[];
}

export interface RunCommandOptions {
  /** Working directory: the project root. */
  cwd: string;
  /** Receives the output of the command as it is written (stdout and stderr). */
  onOutput?: (chunk: string) => void;
  /** Lines of output kept in `tail` (default 20). */
  tailLines?: number;
}

/**
 * Runs a command line in the system shell (`/bin/sh` on Unix, `cmd.exe` on Windows),
 * so it may use the shell's syntax: `&&`, pipes, redirections, variables.
 * Never throws: a command that cannot start has `exitCode: null` and `error`.
 */
export function runShellCommand(command: string, options: RunCommandOptions): Promise<CommandResult> {
  const started = Date.now();
  const keep = options.tailLines ?? 20;
  let tail: string[] = [];
  let partial = "";
  const collect = (chunk: Buffer) => {
    const text = chunk.toString("utf8");

    options.onOutput?.(text);
    const lines = (partial + text).split(/\r?\n/);

    partial = lines.pop() ?? "";
    tail = [...tail, ...lines].slice(-keep);
  };

  return new Promise((resolve) => {
    let settled = false;
    const finish = (exitCode: number | null, signal: NodeJS.Signals | null, error?: string) => {
      if (settled) {
        return;
      }

      settled = true;

      if (partial) {
        tail = [...tail, partial].slice(-keep);
      }

      resolve({
        command,
        exitCode,
        signal,
        ...(error !== undefined && { error }),
        durationMs: Date.now() - started,
        tail: tail.filter((l) => l.trim() !== ""),
      });
    };
    const child = spawn(command, { cwd: options.cwd, shell: true, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (error) => finish(null, null, error.message));
    child.on("close", (code, signal) => finish(code, signal));
  });
}
