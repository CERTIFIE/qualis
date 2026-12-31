import type { Rating } from "@qualis/schema";

/** A band of the ratio; `limit` is the highest ratio in it, null for the last band. */
type Band = { letter: Rating; from: number; to: number; limit: number | null };

/**
 * The A–E bands of the debt ratio on the meter (default thresholds 5/10/20/50 %), as percentages of its width on a
 * square-root scale: the narrow A and B bands stay readable next to D and E.
 */
export class DebtBands {
  /** Above it the rating is the worst. */
  static readonly HIGHEST_LIMIT = 50;

  static readonly ALL: readonly Band[] = [
    { letter: "A", from: DebtBands.position(0), to: DebtBands.position(5), limit: 5 },
    { letter: "B", from: DebtBands.position(5), to: DebtBands.position(10), limit: 10 },
    { letter: "C", from: DebtBands.position(10), to: DebtBands.position(20), limit: 20 },
    { letter: "D", from: DebtBands.position(20), to: DebtBands.position(50), limit: 50 },
    { letter: "E", from: DebtBands.position(50), to: DebtBands.position(100), limit: null },
  ];

  static position(ratio: number): number {
    return Math.sqrt(Math.min(100, Math.max(0, ratio)) / 100) * 100;
  }
}
