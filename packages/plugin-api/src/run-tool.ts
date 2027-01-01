import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { findExecutable } from "./executables.js";

/** How a plugin runs a program installed on the machine. */
export interface ToolOptions {
  /** The folder the program runs in: one of the plugin, as in the analysed project a program may read its settings. */
  cwd: string;
  /** The program that runs the tool where the tool is a batch file, which Node.js does not start (`ruby`, on Windows). */
  interpreter?: string;
  /** The environment variables the tool does not get. */
  withoutEnv?: RegExp;
  timeoutMinutes: number;
  /** The command that installs the tool, for the message when it is missing. */
  install: string;
}

/** The command of a tool, or undefined when it is not installed. */
function commandOf(name: string, interpreter?: string): [string, ...string[]] | undefined {
  const tool = findExecutable(name);
  const isBatch = tool !== undefined && /\.(?:bat|cmd)$/i.test(tool);
  const runner = isBatch && interpreter !== undefined ? findExecutable(interpreter) : undefined;

  if (runner !== undefined) {
    return [runner, "-S", name];
  }

  return tool === undefined ? undefined : [tool];
}

/**
 * Runs a program installed on the machine, found with `findExecutable`, and gives what it wrote to the error output.
 * An exit code other than 0 is not an error, as most analyzers use it to say that they found something: whether the
 * program did its work is told by its report. Throws when it is not installed or takes too long.
 */
export async function runTool(name: string, args: readonly string[], options: ToolOptions): Promise<string> {
  const command = commandOf(name, options.interpreter);

  if (command === undefined) {
    throw new Error(`the \`${name}\` command was not found (${options.install})`);
  }

  const [program, ...first] = command;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([variable]) => !(options.withoutEnv?.test(variable) ?? false)),
  );

  try {
    const { stderr } = await promisify(execFile)(program, [...first, ...args], {
      cwd: options.cwd,
      env,
      timeout: options.timeoutMinutes * 60_000,
      maxBuffer: 64 * 1024 * 1024,
    });

    return stderr;
  } catch (error) {
    if (error instanceof Error && "killed" in error && error.killed) {
      throw new Error(`\`${name}\` did not finish in ${options.timeoutMinutes} minutes`, { cause: error });
    }

    const errors = error instanceof Error && "stderr" in error ? error.stderr : undefined;

    return typeof errors === "string" && errors !== "" ? errors : String(error);
  }
}
