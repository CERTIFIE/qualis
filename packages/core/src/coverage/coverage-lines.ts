import type { FileLines, LineCoverage } from "./line-coverage.js";

/** How the coverage of a line adds up when a report or several reports give it more than once. */
export class CoverageLines {
  /** The lines of the largest file analysed (2 MB), all empty. */
  private static readonly MAX_BLOCK = 2 * 1024 * 1024;

  /**
   * Adds the coverage of a line: its hits add up, its conditions take the larger count. A line that has line data
   * anywhere is a line to cover, also if an earlier entry had only branches.
   */
  static merge(target: FileLines, line: number, value: LineCoverage): void {
    const existing = target.get(line);

    if (!existing) {
      target.set(line, { ...value });

      return;
    }

    if (!value.branchOnly) {
      delete existing.branchOnly;
    }

    existing.hits += value.hits;
    existing.conditions = Math.max(existing.conditions, value.conditions);
    existing.coveredConditions = Math.max(existing.coveredConditions, value.coveredConditions);
  }

  /**
   * Adds the hits of a block to each of its lines. A block longer than any analysed file is not of a source: it is left
   * out, or a single entry of a report could fill the memory.
   */
  static block(target: FileLines, first: number, last: number, hits: number): void {
    if (last - first >= CoverageLines.MAX_BLOCK) {
      return;
    }

    for (let line = first; line <= last; line++) {
      CoverageLines.merge(target, line, { hits, conditions: 0, coveredConditions: 0 });
    }
  }

  /**
   * Sets the branches of a line: `total` conditions of which `covered` ran. `add` adds them to the conditions the line
   * has (LCOV writes each branch once); otherwise the larger count wins (a method can be reported more than once). A
   * line with branches only is marked as such.
   */
  static branches(target: FileLines, line: number, total: number, covered: number, add = false): void {
    const entry = target.get(line) ?? { hits: 0, conditions: 0, coveredConditions: 0, branchOnly: true as const };

    entry.conditions = add ? entry.conditions + total : Math.max(entry.conditions, total);
    entry.coveredConditions = add ? entry.coveredConditions + covered : Math.max(entry.coveredConditions, covered);
    target.set(line, entry);
  }

  /** The lines of a file in a map of files, created when missing. */
  static of(files: Map<string, FileLines>, file: string): FileLines {
    const lines = files.get(file) ?? new Map<number, LineCoverage>();

    files.set(file, lines);

    return lines;
  }
}
