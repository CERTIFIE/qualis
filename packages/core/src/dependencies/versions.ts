/**
 * Version comparison for package versions of npm (SemVer), NuGet (up to four numeric parts) and RubyGems (letters mark a pre-release),
 * and evaluation of the affected ranges of the advisory databases.
 */
type ParsedVersion = {
  parts: number[];
  pre: string[];
};

/** An OSV range event (`introduced`, `fixed`, `last_affected` or `limit`). */
export type OsvEvent = { introduced?: string; fixed?: string; last_affected?: string; limit?: string };

export class Versions {
  private static parse(version: string): ParsedVersion | null {
    const v = version
      .trim()
      .replace(/^[vV=]/, "")
      .split("+")[0]!;
    const m = /^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?$/.exec(v);

    if (!m) {
      return Versions.parseGem(v);
    }

    return { parts: m[1]!.split(".").map(Number), pre: m[2] ? m[2].toLowerCase().split(".") : [] };
  }

  /** A pre-release of RubyGems, `7.1.0.rc1`: what follows the first letter, its numbers apart from its letters. */
  private static parseGem(version: string): ParsedVersion | null {
    const m = /^(\d+(?:\.\d+)*)\.([A-Za-z][0-9A-Za-z]*(?:\.[0-9A-Za-z]+)*)$/.exec(version);

    return m ? { parts: m[1]!.split(".").map(Number), pre: m[2]!.toLowerCase().match(/\d+|[a-z]+/g) ?? [] } : null;
  }

  /** True when the text is a plain version number (not a range, tag, URL or path). */
  static isVersion(version: string): boolean {
    return Versions.parse(version) !== null;
  }

  /**
   * Compares two versions: negative when `a` < `b`, 0 when equal, positive when `a` > `b`.
   * Missing numeric parts count as 0 (`1.2` = `1.2.0` = `1.2.0.0`); a pre-release is lower than its release.
   * Text that is not a version compares as text, after every version.
   */
  static compare(a: string, b: string): number {
    const x = Versions.parse(a);
    const y = Versions.parse(b);

    if (x && y) {
      return Versions.compareParts(x.parts, y.parts) || Versions.comparePre(x.pre, y.pre);
    }

    if (x) {
      return -1;
    }

    return y ? 1 : a.localeCompare(b);
  }

  /** Numeric parts, a missing one counting as 0. */
  private static compareParts(x: number[], y: number[]): number {
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? 0) - (y[i] ?? 0);

      if (d !== 0) {
        return d;
      }
    }

    return 0;
  }

  /** Pre-release identifiers: a release is above its pre-releases; then identifier by identifier, as SemVer orders them. */
  private static comparePre(x: string[], y: string[]): number {
    if (x.length === 0 || y.length === 0) {
      return y.length - x.length;
    }

    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = Versions.compareIdentifier(x[i], y[i]);

      if (d !== 0) {
        return d;
      }
    }

    return 0;
  }

  /** Two pre-release identifiers: a missing one first, numbers below text, numbers by value, text by code unit. */
  private static compareIdentifier(p: string | undefined, q: string | undefined): number {
    if (p === undefined || q === undefined) {
      return (p === undefined ? -1 : 0) + (q === undefined ? 1 : 0);
    }

    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);

    if (pn && qn) {
      return Number(p) - Number(q);
    }

    if (pn !== qn) {
      return pn ? -1 : 1;
    }

    if (p === q) {
      return 0;
    }

    return p < q ? -1 : 1;
  }

  /** A GitHub range constraint split into its operator (`>=`, `<=`, `>`, `<`, `=`; `=` when absent) and its version. */
  private static splitConstraint(constraint: string): { operator: string; operand: string } {
    const operator = [">=", "<=", ">", "<", "="].find((op) => constraint.startsWith(op));

    return { operator: operator ?? "=", operand: constraint.slice(operator?.length ?? 0).trim() };
  }

  /**
   * True when `version` is in a range written as the GitHub Advisory Database writes it:
   * comma-separated constraints, all of which must hold (`>= 4.0.0, < 4.17.19`, `= 1.2.3`, `<= 2.0`).
   */
  static inGithubRange(version: string, range: string): boolean {
    const constraints = range
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    if (constraints.length === 0) {
      return false;
    }

    return constraints.every((c) => {
      const { operator, operand } = Versions.splitConstraint(c);

      if (operand === "") {
        return false;
      }

      const d = Versions.compare(version, operand);

      switch (operator) {
        case ">=":
          return d >= 0;
        case "<=":
          return d <= 0;
        case ">":
          return d > 0;
        case "<":
          return d < 0;
        default:
          return d === 0;
      }
    });
  }

  /**
   * The version that fixes `version` according to the events of an OSV range, `null` when the range
   * affects the version and has no fix, `undefined` when the range does not affect the version.
   */
  static osvFix(version: string, events: OsvEvent[]): string | null | undefined {
    let introduced: string | undefined;
    const ordered = [...events].sort((a, b) => Versions.compareEvents(a, b));

    for (const event of ordered) {
      if (event.introduced !== undefined) {
        introduced = event.introduced;
        continue;
      }

      const affected = introduced !== undefined && Versions.atLeast(version, introduced);

      // A `fixed` event names the fix; a `last_affected` one ends the range without a fix.
      if (affected && event.fixed !== undefined && Versions.compare(version, event.fixed) < 0) {
        return event.fixed;
      }

      if (affected && event.last_affected !== undefined && Versions.compare(version, event.last_affected) <= 0) {
        return null;
      }

      if (event.fixed !== undefined || event.last_affected !== undefined) {
        introduced = undefined;
      }
    }

    return introduced !== undefined && Versions.atLeast(version, introduced) ? null : undefined;
  }

  /** Whether `version` is at or after an `introduced` event (`0` is the start of history). */
  private static atLeast(version: string, introduced: string): boolean {
    return introduced === "0" || Versions.compare(version, introduced) >= 0;
  }

  /** Orders OSV events by their version, `0` first. */
  private static compareEvents(a: OsvEvent, b: OsvEvent): number {
    const va = Object.values(a)[0] as string;
    const vb = Object.values(b)[0] as string;

    if (va === "0") {
      return -1;
    }

    if (vb === "0") {
      return 1;
    }

    return Versions.compare(va, vb);
  }

  /** Text of the affected versions of an OSV range, e.g. `>= 4.0.0, < 4.17.19`. */
  static osvRangeText(events: OsvEvent[]): string {
    const parts: string[] = [];
    let open: string | undefined;

    for (const e of events) {
      if (e.introduced !== undefined) {
        open = e.introduced === "0" ? "" : `>= ${e.introduced}`;
      } else if (e.fixed !== undefined || e.last_affected !== undefined) {
        const end = e.fixed !== undefined ? `< ${e.fixed}` : `<= ${e.last_affected}`;

        parts.push([open, end].filter(Boolean).join(", "));
        open = undefined;
      }
    }

    if (open !== undefined) {
      parts.push(open || "all versions");
    }

    return parts.join(" | ");
  }
}
