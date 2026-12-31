/** Keeps the last lines of the output of a command, and passes every chunk on. */
export class OutputCollector {
  private tail: string[] = [];
  /** The last line, not ended yet. */
  private partial = "";

  constructor(
    private readonly keep: number,
    private readonly onOutput?: (chunk: string) => void,
  ) {}

  collect(chunk: Buffer): void {
    const text = chunk.toString("utf8");

    this.onOutput?.(text);

    const lines = (this.partial + text).split(/\r?\n/);

    this.partial = lines.pop() ?? "";
    this.tail = [...this.tail, ...lines].slice(-this.keep);
  }

  /** The last lines that are not blank. */
  lines(): string[] {
    const lines = this.partial ? [...this.tail, this.partial].slice(-this.keep) : this.tail;

    return lines.filter((l) => l.trim() !== "");
  }
}
