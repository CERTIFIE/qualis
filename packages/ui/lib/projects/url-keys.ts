/** The names that identify projects and solutions in the URLs. */
export class UrlKeys {
  /** Keys are part of the URLs (/p/<key>): a safe character set only. */
  static isSafe(key: string): boolean {
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(key) && key !== "." && key !== "..";
  }

  /** A solution name as an id: lower-case letters, digits and dashes. */
  static ofSolution(name: string): string {
    const words =
      name
        .toLowerCase()
        .normalize("NFKD")
        .match(/[a-z0-9]+/g) ?? [];

    return words.join("-").slice(0, 64) || "solution";
  }

  /** `wanted`, or `wanted-2`, `wanted-3`… when it is taken. */
  static unique(wanted: string, taken: readonly string[]): string {
    const used = new Set(taken);
    let candidate = wanted;
    let n = 1;

    while (used.has(candidate)) {
      n++;
      candidate = `${wanted}-${n}`;
    }

    return candidate;
  }
}
