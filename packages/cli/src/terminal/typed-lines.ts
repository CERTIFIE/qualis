import { createInterface } from "node:readline/promises";

/**
 * The lines of an input, one reader for all the questions of a run: lines that come together (pasted, or from a pipe)
 * wait for the next question, also after the prompt that read the first of them is closed.
 */
export class TypedLines {
  private static readonly OF = new WeakMap<NodeJS.ReadableStream, TypedLines>();

  private readonly lines: AsyncIterator<string>;

  private constructor(private readonly input: NodeJS.ReadableStream) {
    // The iterator buffers lines typed (or pasted) ahead of the question; `question` of the interface would drop them.
    this.lines = createInterface({ input, terminal: false })[Symbol.asyncIterator]();
  }

  /** The lines of an input, the same object each time. */
  static of(input: NodeJS.ReadableStream): TypedLines {
    const lines = TypedLines.OF.get(input) ?? new TypedLines(input);

    TypedLines.OF.set(input, lines);

    return lines;
  }

  /** The next line; undefined when the input ended. */
  async next(): Promise<string | undefined> {
    this.input.resume();
    const next = await this.lines.next();

    return next.done ? undefined : next.value;
  }

  /** Stops reading until the next question, so that the input does not keep the process alive. */
  pause(): void {
    this.input.pause();
  }
}
