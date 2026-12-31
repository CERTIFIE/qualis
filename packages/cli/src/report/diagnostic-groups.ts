import type { Report } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";

type Group = { source: string; message: string; paths: string[]; count: number };

/**
 * Diagnostics as lines, the same message once with a count (and its first files): a warning repeated for 20 files
 * must not hide the one that matters.
 */
export class DiagnosticGroups {
  /** How many files of a repeated message are named. */
  private static readonly MAX_PATHS = 3;

  static lines(diagnostics: Report["diagnostics"]): string[] {
    const groups = new Map<string, Group>();

    for (const d of diagnostics) {
      const key = `${d.source}\0${d.message}`;
      const group = groups.get(key) ?? { source: d.source, message: d.message, paths: [], count: 0 };

      group.count++;

      if (d.path) {
        group.paths.push(d.path);
      }

      groups.set(key, group);
    }

    return [...groups.values()].map((group) => DiagnosticGroups.line(group));
  }

  private static line(group: Group): string {
    const [first = ""] = group.message.split("\n");
    const repeated = group.count > 1 && group.paths.length === 0 ? ` (${group.count}×)` : "";

    return `${group.source}: ${DiagnosticGroups.where(group)}${SafeText.line(first)}${repeated}`;
  }

  private static where({ paths, count }: Group): string {
    const shown = paths.slice(0, DiagnosticGroups.MAX_PATHS).map((p) => SafeText.line(p));

    if (paths.length === 0) {
      return "";
    }

    if (paths.length === 1) {
      return `${shown.join("")}: `;
    }

    const more = paths.length > DiagnosticGroups.MAX_PATHS ? ", …" : "";

    return `${count}× (${shown.join(", ")}${more}): `;
  }
}
