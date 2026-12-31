import type { ProgressEvent } from "@qualis/core";
import { Style } from "./style.js";

/** The progress of an analysis on stderr: one line rewritten in place on a terminal, and the test commands. */
export class ProgressLine {
  private static readonly CLEAR = "\r\x1b[K";

  constructor(private readonly quiet: boolean) {}

  show(event: ProgressEvent): void {
    if (this.quiet) {
      return;
    }

    if (event.type === "command") {
      const command = Style.bold(`$ ${event.command}`);
      const position = Style.dim(` (tests.run ${event.index}/${event.total})`);

      this.clear();
      process.stderr.write(`${command}${position}\n`);
    } else if (event.type === "file-analyzed") {
      this.rewrite(`Analysing ${event.done}/${event.total}`);
    } else if (event.type === "phase") {
      this.rewrite(`Computing ${event.name}…`);
    }
  }

  /** Clears the line, before anything else is printed. */
  clear(): void {
    if (!this.quiet && process.stderr.isTTY) {
      process.stderr.write(ProgressLine.CLEAR);
    }
  }

  private rewrite(text: string): void {
    if (process.stderr.isTTY) {
      process.stderr.write(`\r${Style.dim(text)}\x1b[K`);
    }
  }
}
