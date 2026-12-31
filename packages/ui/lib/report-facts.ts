import type { FileReport, Issue, IssueType, Severity } from "@qualis/schema";
import { Vocabulary } from "./vocabulary";

/** Small facts read from a report that more than one screen shows. */
export class ReportFacts {
  static worstSeverity(issues: readonly Issue[], type: IssueType): Severity | null {
    return Vocabulary.SEVERITIES.find((s) => issues.some((i) => i.type === type && i.severity === s)) ?? null;
  }

  /** The languages of the source code (test code is counted apart), the largest first. */
  static languages(files: readonly FileReport[]): Array<{ id: string; ncloc: number; files: number }> {
    const languages = new Map<string, { id: string; ncloc: number; files: number }>();

    for (const { language: id, measures } of files.filter((f) => !f.test)) {
      const known = languages.get(id) ?? { id, ncloc: 0, files: 0 };

      languages.set(id, { id, ncloc: known.ncloc + measures.ncloc, files: known.files + 1 });
    }

    return [...languages.values()].sort((a, b) => b.ncloc - a.ncloc);
  }

  /** The covered part of a file's lines, as a percentage; null without coverage data or lines to cover. */
  static lineCoverage(this: void, file: FileReport): number | null {
    if (!file.coverage) {
      return null;
    }

    const { coveredLines, uncoveredLines } = file.coverage;
    const total = coveredLines.length + uncoveredLines.length;

    return total ? (coveredLines.length / total) * 100 : null;
  }
}
