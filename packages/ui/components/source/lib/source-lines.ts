import type { FileCoverage, Issue } from "@qualis/schema";
import type { FileView } from "@/lib/file-view";
import type { I18n } from "@/lib/i18n/i18n";
import { LineMarks, type RangeMark } from "@/lib/line-marks";
import type { SourceLine } from "../types/source-line";
import { Tokenizer } from "@/lib/tokenizer";

/** The lines of a source file, with coverage, duplications, new code and issues marked. */
export class SourceLines {
  private static readonly MARK: Readonly<Record<Issue["type"], string>> = {
    bug: "error",
    vulnerability: "error",
    "security-hotspot": "hot",
    "code-smell": "smell",
  };

  static of(text: string, { file, issues, duplications }: FileView, i18n: I18n): SourceLine[] {
    const tokens = Tokenizer.tokenize(text.replace(/\n$/, "").split("\n"), file.language);
    const coverage = SourceLines.coverage(file.coverage, i18n);
    const newLines = new Set(file.newLines);

    return tokens.map((segments, index) => {
      const number = index + 1;
      const marks = issues.flatMap((issue) => SourceLines.mark(issue, number));

      return {
        number,
        pieces: LineMarks.split(segments, marks),
        coverage: coverage.get(number) ?? null,
        isDuplicated: duplications.some((d) => number >= d.startLine && number <= d.endLine),
        isNew: newLines.has(number),
        hasIssue: marks.length > 0,
        issues: issues.filter((i) => i.range.endLine === number),
      };
    });
  }

  private static coverage(
    coverage: FileCoverage | undefined,
    { t }: I18n,
  ): Map<number, NonNullable<SourceLine["coverage"]>> {
    const lines = new Map<number, NonNullable<SourceLine["coverage"]>>();

    for (const line of coverage?.coveredLines ?? []) {
      lines.set(line, { state: "ok", text: t("source.covered") });
    }

    for (const line of coverage?.uncoveredLines ?? []) {
      lines.set(line, { state: "no", text: t("source.notCovered") });
    }

    for (const { line, covered, total } of coverage?.partialLines ?? []) {
      lines.set(line, { state: "part", text: t("source.partiallyCovered", { covered, total }) });
    }

    return lines;
  }

  /** The part of a line that an issue is about; none when the issue is elsewhere. */
  private static mark({ range, type }: Issue, line: number): RangeMark[] {
    if (line < range.startLine || line > range.endLine) {
      return [];
    }

    return [
      {
        start: line === range.startLine ? range.startColumn - 1 : 0,
        end: line === range.endLine ? range.endColumn - 1 : Number.MAX_SAFE_INTEGER,
        cls: SourceLines.MARK[type],
      },
    ];
  }
}
