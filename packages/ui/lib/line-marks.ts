import type { Segment, TokenKind } from "./tokenizer";

export type RangeMark = { start: number; end: number; cls: string };
export type Piece = { text: string; kind: TokenKind; mark?: string };

/** The marks of the issues on a line of code. */
export class LineMarks {
  /** Splits the segments of a line at the issue ranges (0-based, end exclusive) so that each piece has one mark. */
  static split(segments: Segment[], ranges: readonly RangeMark[]): Piece[] {
    if (!ranges.length) {
      return segments;
    }

    const pieces: Piece[] = [];
    let at = 0;

    for (const segment of segments) {
      pieces.push(...LineMarks.pieces(segment, at, ranges));
      at += segment.text.length;
    }

    return pieces;
  }

  private static pieces(segment: Segment, start: number, ranges: readonly RangeMark[]): Piece[] {
    const end = start + segment.text.length;
    const cuts = ranges.flatMap((r) => [r.start, r.end]).filter((cut) => cut > start && cut < end);
    const from = [start, ...new Set(cuts.sort((a, b) => a - b))];

    return from.map((a, k) => {
      const b = from[k + 1] ?? end;
      const mark = ranges.find((r) => a >= r.start && b <= r.end);

      return { text: segment.text.slice(a - start, b - start), kind: segment.kind, ...(mark && { mark: mark.cls }) };
    });
  }
}
