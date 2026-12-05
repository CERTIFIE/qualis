/**
 * Version comparison for package versions of npm (SemVer) and NuGet (up to four numeric parts),
 * and evaluation of the affected ranges of the advisory databases.
 */

interface ParsedVersion {
  parts: number[];
  pre: string[];
}

function parse(version: string): ParsedVersion | null {
  const v = version.trim().replace(/^[vV=]/, "").replace(/\+.*$/, "");
  const m = /^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?$/.exec(v);

  if (!m) {
    return null;
  }

  return { parts: m[1]!.split(".").map(Number), pre: m[2] ? m[2].toLowerCase().split(".") : [] };
}

/** True when the text is a plain version number (not a range, tag, URL or path). */
export function isVersion(version: string): boolean {
  return parse(version) !== null;
}

/**
 * Compares two versions: negative when `a` < `b`, 0 when equal, positive when `a` > `b`.
 * Missing numeric parts count as 0 (`1.2` = `1.2.0` = `1.2.0.0`); a pre-release is lower than its release.
 * Text that is not a version compares as text, after every version.
 */
export function compareVersions(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);

  if (!x || !y) {
    return x ? -1 : y ? 1 : a.localeCompare(b);
  }

  const n = Math.max(x.parts.length, y.parts.length);

  for (let i = 0; i < n; i++) {
    const d = (x.parts[i] ?? 0) - (y.parts[i] ?? 0);

    if (d !== 0) {
      return d;
    }
  }

  if (x.pre.length === 0 || y.pre.length === 0) {
    return y.pre.length - x.pre.length;
  }

  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];

    if (p === undefined) {
      return -1;
    }

    if (q === undefined) {
      return 1;
    }

    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);

    if (pn && qn) {
      const d = Number(p) - Number(q);

      if (d !== 0) {
        return d;
      }
    } else if (pn !== qn) {
      return pn ? -1 : 1;
    } else if (p !== q) {
      return p < q ? -1 : 1;
    }
  }

  return 0;
}

/**
 * True when `version` is in a range written as the GitHub Advisory Database writes it:
 * comma-separated constraints, all of which must hold (`>= 4.0.0, < 4.17.19`, `= 1.2.3`, `<= 2.0`).
 */
export function inGithubRange(version: string, range: string): boolean {
  const constraints = range.split(",").map((c) => c.trim()).filter(Boolean);

  if (constraints.length === 0) {
    return false;
  }

  return constraints.every((c) => {
    const m = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(c);

    if (!m) {
      return false;
    }

    const d = compareVersions(version, m[2]!);

    switch (m[1] ?? "=") {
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

/** An OSV range event (`introduced`, `fixed`, `last_affected` or `limit`). */
export type OsvEvent = { introduced?: string; fixed?: string; last_affected?: string; limit?: string };

/**
 * The version that fixes `version` according to the events of an OSV range, `null` when the range
 * affects the version and has no fix, `undefined` when the range does not affect the version.
 */
export function osvFix(version: string, events: OsvEvent[]): string | null | undefined {
  let introduced: string | undefined;
  const ordered = [...events].sort((a, b) => {
    const va = Object.values(a)[0] as string;
    const vb = Object.values(b)[0] as string;

    if (va === "0") {
      return -1;
    }

    if (vb === "0") {
      return 1;
    }

    return compareVersions(va, vb);
  });

  for (const event of ordered) {
    if (event.introduced !== undefined) {
      introduced = event.introduced;
    } else if (event.fixed !== undefined) {
      if (introduced !== undefined && (introduced === "0" || compareVersions(version, introduced) >= 0) && compareVersions(version, event.fixed) < 0) {
        return event.fixed;
      }

      introduced = undefined;
    } else if (event.last_affected !== undefined) {
      if (introduced !== undefined && (introduced === "0" || compareVersions(version, introduced) >= 0) && compareVersions(version, event.last_affected) <= 0) {
        return null;
      }

      introduced = undefined;
    }
  }

  if (introduced !== undefined && (introduced === "0" || compareVersions(version, introduced) >= 0)) {
    return null;
  }

  return undefined;
}

/** Text of the affected versions of an OSV range, e.g. `>= 4.0.0, < 4.17.19`. */
export function osvRangeText(events: OsvEvent[]): string {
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
