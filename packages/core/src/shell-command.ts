import { spawn, spawnSync } from "node:child_process";
import { findExecutable } from "@qualis/plugin-api";
import type { CommandResult } from "./command-result.js";
import { OutputCollector } from "./output-collector.js";
import type { RunCommandOptions } from "./run-command-options.js";

/** How the system shell is started for a command line. */
type ShellInvocation = { file: string; args: string[]; env: NodeJS.ProcessEnv };

/**
 * Runs a command line in the system shell (`/bin/sh` on Unix, `cmd.exe` on Windows), so it may use the shell's syntax:
 * `&&`, pipes, redirections, variables.
 */
export class ShellCommand {
  private static readonly WINDOWS = process.platform === "win32";

  /** Never throws: a command that cannot start or runs out of time has `exitCode: null` and `error`. */
  static run(command: string, options: RunCommandOptions): Promise<CommandResult> {
    const started = Date.now();
    const output = new OutputCollector(options.tailLines ?? 20, options.onOutput);
    const shell = ShellCommand.invocation(command);

    return new Promise((resolve) => {
      let settled = false;
      let timedOut = false;
      let timer: NodeJS.Timeout | undefined;

      // A process group of its own on Unix, so that the time limit stops the processes the shell started too.
      const child = spawn(shell.file, shell.args, {
        cwd: options.cwd,
        env: shell.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        windowsVerbatimArguments: ShellCommand.WINDOWS,
        detached: !ShellCommand.WINDOWS,
      });

      // The command's processes do not outlive Qualis, also when it is interrupted.
      const stopOnExit = () => child.pid !== undefined && ShellCommand.stopTree(child.pid);

      process.once("exit", stopOnExit);

      const finish = (exitCode: number | null, signal: NodeJS.Signals | null, error?: string) => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);
        process.off("exit", stopOnExit);

        const reason = timedOut ? "stopped at the time limit" : error;

        resolve({
          command,
          exitCode: timedOut ? null : exitCode,
          signal,
          ...(reason !== undefined && { error: reason }),
          durationMs: Date.now() - started,
          tail: output.lines(),
        });
      };

      if (options.timeoutMs !== undefined) {
        timer = setTimeout(() => {
          timedOut = true;
          stopOnExit();
        }, options.timeoutMs);
      }

      child.stdout.on("data", (chunk: Buffer) => output.collect(chunk));
      child.stderr.on("data", (chunk: Buffer) => output.collect(chunk));
      child.on("error", (error) => finish(null, null, error.message));
      child.on("close", (code, signal) => finish(code, signal));
    });
  }

  /**
   * The system shell, started by its absolute path with the command line as an argument: `/bin/sh -c` on Unix,
   * `%ComSpec% /d /s /c` on Windows. On Windows `NoDefaultCurrentDirectoryInExePath` stops cmd.exe from looking up the
   * programs of the command line (`npx`, `dotnet`) in the current folder, which is the analysed project, before PATH.
   */
  private static invocation(command: string): ShellInvocation {
    if (!ShellCommand.WINDOWS) {
      return { file: "/bin/sh", args: ["-c", command], env: process.env };
    }

    const file = process.env["ComSpec"] ?? findExecutable("cmd.exe") ?? "C:\\Windows\\System32\\cmd.exe";

    return {
      file,
      args: ["/d", "/s", "/c", `"${command}"`],
      env: { ...process.env, NoDefaultCurrentDirectoryInExePath: "1" },
    };
  }

  /** Stops a command and every process it started: its process group on Unix, its process tree on Windows. */
  private static stopTree(pid: number): void {
    try {
      if (!ShellCommand.WINDOWS) {
        process.kill(-pid, "SIGKILL");

        return;
      }

      const taskkill = findExecutable("taskkill.exe");

      if (taskkill !== undefined) {
        spawnSync(taskkill, ["/pid", String(pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
      }
    } catch {
      // Already ended.
    }
  }
}
