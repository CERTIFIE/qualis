/** The output of `git diff --unified=0`. */
export class UnifiedDiff {
  private static readonly ESCAPES: Readonly<Record<string, number>> = {
    a: 7,
    b: 8,
    t: 9,
    n: 10,
    v: 11,
    f: 12,
    r: 13,
    '"': 34,
    "\\": 92,
  };

  private readonly files = new Map<string, number[]>();
  /** The changed lines of the current file; null for a deleted one. */
  private current: number[] | null = null;
  /** The lines of the current hunk not read yet: text of the files, whatever it looks like. */
  private removed = 0;
  private added = 0;

  private constructor() {}

  /** The added or changed line numbers per file. */
  static parse(diff: string): Map<string, number[]> {
    const parser = new UnifiedDiff();

    for (const line of diff.split("\n")) {
      parser.read(line);
    }

    return parser.files;
  }

  private read(line: string): void {
    if (this.removed > 0 && line.startsWith("-")) {
      this.removed--;
    } else if (this.added > 0 && line.startsWith("+")) {
      this.added--;
    } else if (line.startsWith("+++ ")) {
      this.current = this.target(line.slice(4));
    } else if (line.startsWith("@@")) {
      this.hunk(line);
    }
  }

  /** The line list of the file a `+++` line names; null for a deleted file. */
  private target(name: string): number[] | null {
    // Git ends a name that contains a space with a tab.
    const target = UnifiedDiff.unquote(name.replace(/\t$/, ""));

    if (target === "/dev/null") {
      return null;
    }

    const p = target.startsWith("b/") ? target.slice(2) : target;
    const lines = this.files.get(p) ?? [];

    this.files.set(p, lines);

    return lines;
  }

  /** A hunk header (`@@ -1,2 +3,4 @@`): its new lines, and how many lines of text follow. */
  private hunk(line: string): void {
    const match = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);

    if (!match) {
      return;
    }

    const start = Number(match[2]);

    this.removed = Number(match[1] ?? 1);
    this.added = Number(match[3] ?? 1);
    this.current?.push(...Array.from({ length: this.added }, (_, i) => start + i));
  }

  /** The name git writes as a C string (`"b/a\"b.ts"`) when it has quotes, backslashes or control characters. */
  private static unquote(name: string): string {
    if (!name.startsWith('"') || !name.endsWith('"')) {
      return name;
    }

    return name
      .slice(1, -1)
      .replace(/\\([0-7]{3}|.)/g, (_, code: string) =>
        String.fromCodePoint(UnifiedDiff.ESCAPES[code] ?? Number.parseInt(code, 8)),
      );
  }
}
