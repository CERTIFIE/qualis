import { errorLine } from "./format.js";
import { VERSION, EXIT } from "./common.js";
import { HELP } from "./help.js";
import { runAnalyze } from "./commands/analyze.js";
import { runRules } from "./commands/rules.js";
import { runInit } from "./commands/init.js";
import { runValidate } from "./commands/validate.js";
import { runUi } from "./commands/ui.js";
import { runResult } from "./commands/result.js";

export { findReport } from "./commands/validate.js";
export { VERSION, EXIT, isCI } from "./common.js";

/** Entry point; returns the process exit code. */
export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;

  try {
    switch (command) {
      case "analyze":
        return await runAnalyze(rest);
      case "rules":
        return await runRules(rest);
      case "init":
        return await runInit(rest);
      case "validate":
        return runValidate(rest);
      case "ui":
        return await runUi(rest);
      case "result":
        return runResult(rest);
      case "--version":
      case "-V":
        process.stdout.write(VERSION + "\n");

        return EXIT.ok;
      case undefined:
      case "help":
      case "--help":
      case "-h":
        process.stdout.write(HELP);

        return EXIT.ok;
      default:
        process.stderr.write(`Unknown command "${command}".\n\n${HELP}`);

        return EXIT.error;
    }
  } catch (error) {
    process.stderr.write(errorLine((error as Error).message));

    return EXIT.error;
  }
}
