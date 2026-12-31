import type { CoverageMeasures, FileCoverage } from "@qualis/schema";
import type { CoverageData, FileLines } from "./line-coverage.js";

/** The coverage measures of the report: of the project, of its new code, of each file. */
export class CoverageSummary {
  /** Aggregates coverage, optionally restricted to some lines per file; null without coverage data. */
  static measures(data: CoverageData, restrictTo?: Map<string, Set<number>>): CoverageMeasures | null {
    if (data.size === 0) {
      return null;
    }

    const counts = { lines: 0, coveredLines: 0, conditions: 0, coveredConditions: 0 };

    for (const [file, lines] of data) {
      const allowed = restrictTo?.get(file);

      if (!restrictTo || allowed) {
        CoverageSummary.count(lines, allowed, counts);
      }
    }

    return {
      linesToCover: counts.lines,
      coveredLines: counts.coveredLines,
      uncoveredLines: counts.lines - counts.coveredLines,
      conditionsToCover: counts.conditions,
      coveredConditions: counts.coveredConditions,
      uncoveredConditions: counts.conditions - counts.coveredConditions,
      lineCoverage: CoverageSummary.percent(counts.coveredLines, counts.lines),
      branchCoverage: CoverageSummary.percent(counts.coveredConditions, counts.conditions),
      coverage: CoverageSummary.percent(
        counts.coveredLines + counts.coveredConditions,
        counts.lines + counts.conditions,
      ),
    };
  }

  /** The covered, uncovered and partly covered lines of a file. */
  static ofFile(lines: FileLines): FileCoverage {
    const covered: number[] = [];
    const uncovered: number[] = [];
    const partial: Array<{ line: number; covered: number; total: number }> = [];

    for (const [line, c] of [...lines].sort((a, b) => a[0] - b[0])) {
      // A branch-only line is no line to cover: only its conditions show (as partial).
      if (!c.branchOnly) {
        (c.hits > 0 ? covered : uncovered).push(line);
      }

      if (c.conditions > 0 && c.coveredConditions < c.conditions) {
        partial.push({ line, covered: c.coveredConditions, total: c.conditions });
      }
    }

    return { coveredLines: covered, uncoveredLines: uncovered, partialLines: partial };
  }

  private static count(
    lines: FileLines,
    allowed: Set<number> | undefined,
    counts: { lines: number; coveredLines: number; conditions: number; coveredConditions: number },
  ): void {
    for (const [line, c] of lines) {
      if (allowed && !allowed.has(line)) {
        continue;
      }

      if (!c.branchOnly) {
        counts.lines++;
        counts.coveredLines += c.hits > 0 ? 1 : 0;
      }

      counts.conditions += c.conditions;
      counts.coveredConditions += c.coveredConditions;
    }
  }

  private static percent(part: number, total: number): number | null {
    return total === 0 ? null : Math.round((part / total) * 1000) / 10;
  }
}
