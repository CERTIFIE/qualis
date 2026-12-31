/** String helpers whose result does not depend on the system locale or backtrack. */
export class Strings {
  /**
   * `value` without the leading and trailing runs of `char` (a loop: a regular expression such as `/-+$/` backtracks
   * on long runs).
   */
  static trimChar(value: string, char: string, ends: { start?: boolean; end?: boolean } = {}): string {
    const { start: fromStart = true, end: fromEnd = true } = ends;
    let first = 0;
    let last = value.length;

    while (fromStart && first < last && value[first] === char) {
      first++;
    }

    while (fromEnd && last > first && value[last - 1] === char) {
      last--;
    }

    return value.slice(first, last);
  }

  /** Ordinal (code unit) string comparison: deterministic regardless of the system locale. */
  static compare(a: string, b: string): number {
    if (a === b) {
      return 0;
    }

    return a < b ? -1 : 1;
  }
}
