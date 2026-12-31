/** Line numbers (1-based) of offsets in a text. */
export class TextLines {
  /** Offset of the start of each line. */
  private readonly starts = [0];

  /** Indexes the lines of a text, to find the lines of many offsets in one pass over it. */
  constructor(text: string) {
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) {
        this.starts.push(i + 1);
      }
    }
  }

  /** Line number of the first occurrence of `needle` from `from`, 1 when absent. */
  static lineOf(text: string, needle: string, from = 0): number {
    const at = text.indexOf(needle, from);

    if (at < 0) {
      return 1;
    }

    let line = 1;

    for (let i = 0; i < at; i++) {
      if (text.charCodeAt(i) === 10) {
        line++;
      }
    }

    return line;
  }

  /** Line number of an offset. */
  at(offset: number): number {
    let lo = 0;
    let hi = this.starts.length - 1;

    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;

      if ((this.starts[mid] ?? 0) <= offset) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    return lo + 1;
  }
}
