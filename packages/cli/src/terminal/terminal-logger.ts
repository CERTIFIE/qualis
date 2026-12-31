import type { Logger, LogLevel } from "@qualis/plugin-api";
import { Style } from "./style.js";

/** The messages of the plugins on stderr: errors always, the others with --verbose. */
export class TerminalLogger implements Logger {
  constructor(private readonly verbose: boolean) {}

  log(level: LogLevel, message: string): void {
    const line = `${level}: ${message}`;

    if (level === "error") {
      process.stderr.write(`${Style.red(line)}\n`);
    } else if (this.verbose) {
      process.stderr.write(`${Style.dim(line)}\n`);
    }
  }
}
