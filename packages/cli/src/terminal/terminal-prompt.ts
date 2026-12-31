import { InputEndedError } from "./input-ended-error.js";
import type { Prompt } from "./prompt.js";
import { TypedLines } from "./typed-lines.js";

/** The questions asked on the terminal qualis runs in. */
export class TerminalPrompt implements Prompt {
  private readonly lines = TypedLines.of(process.stdin);

  /** A person can answer: stdin and stdout are terminals and this is not CI. */
  static canAsk(): boolean {
    return Boolean(process.stdin.isTTY && process.stdout.isTTY) && !process.env["CI"];
  }

  async ask(question: string): Promise<string> {
    process.stdout.write(question);
    const line = await this.lines.next();

    if (line === undefined) {
      // The question has no answer on its line: what is printed next starts on a line of its own.
      process.stdout.write("\n");

      throw new InputEndedError();
    }

    return line;
  }

  write(text: string): void {
    process.stdout.write(text);
  }

  close(): void {
    this.lines.pause();
  }
}
