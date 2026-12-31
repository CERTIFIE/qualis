import type { Rating } from "@qualis/schema";

/** The A–E ratings: their order and the bands of the debt ratio (default thresholds 5 / 10 / 20 / 50 %). */
export class RatingBands {
  private static readonly ORDER: readonly Rating[] = ["A", "B", "C", "D", "E"];
  private static readonly DEBT_LIMITS: ReadonlyArray<[limit: number, rating: Rating]> = [
    [5, "A"],
    [10, "B"],
    [20, "C"],
    [50, "D"],
  ];

  static worst(ratings: readonly Rating[]): Rating | null {
    return [...RatingBands.ORDER].reverse().find((rating) => ratings.includes(rating)) ?? null;
  }

  /** Maintainability rating of a debt ratio. */
  static ofDebtRatio(this: void, ratio: number): Rating {
    return RatingBands.DEBT_LIMITS.find(([limit]) => ratio <= limit)?.[1] ?? "E";
  }

  /** Position of a debt ratio on the A–E bands, 0–100 with equally wide bands. */
  static debtBandPosition(ratio: number): number {
    const limits = RatingBands.DEBT_LIMITS.map(([limit]) => limit);
    const ends = [...limits, 100];
    const band = ends.findIndex((end) => ratio <= end);
    const index = band < 0 ? ends.length - 1 : band;
    const from = ends[index - 1] ?? 0;
    const to = ends[index] ?? 100;

    return ((index + Math.min(1, (ratio - from) / (to - from))) / ends.length) * 100;
  }
}
