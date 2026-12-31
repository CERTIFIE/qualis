/** The report formats `--format` and `output.formats` may name. */
type OutputFormat = "json" | "sarif";

/** The options of `analyze` for what it writes: `--format` and `--history`. */
export class OutputOptions {
  private static readonly FORMATS: readonly string[] = ["json", "sarif"];

  /** The formats of `--format` (comma-separated), or `fallback` without the option. Throws on an unknown format. */
  static formats(list: string | undefined, fallback: OutputFormat[]): OutputFormat[] {
    if (list === undefined) {
      return fallback;
    }

    return list.split(",").map((value) => {
      const format = value.trim();

      if (!OutputOptions.isFormat(format)) {
        throw new Error(`Unknown format "${format}"`);
      }

      return format;
    });
  }

  /** The number of `--history`, or `fallback` without the option. Throws unless it is a non-negative integer. */
  static history(value: string | undefined, fallback: number): number {
    const history = value === undefined ? fallback : Number(value);

    if (!Number.isInteger(history) || history < 0) {
      throw new Error("--history must be a non-negative integer");
    }

    return history;
  }

  /** Checks `--format` and `--history` before an analysis, so that a mistake does not wait for its end. */
  static check(format: string | undefined, history: string | undefined): void {
    OutputOptions.formats(format, []);
    OutputOptions.history(history, 0);
  }

  private static isFormat(value: string): value is OutputFormat {
    return OutputOptions.FORMATS.includes(value);
  }
}
