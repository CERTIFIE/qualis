import type { Delta } from "@/types/delta";

/** Compares a value with the one of the previous analysis. */
export class TrendDelta {
  static between(
    current: number,
    previous: number | undefined,
    lowerIsBetter: boolean,
    format: (n: number) => string,
  ): Delta | null {
    if (previous === undefined) {
      return null;
    }

    const change = current - previous;

    if (Math.abs(change) < 1e-9) {
      return { text: "±0", tone: "flat" };
    }

    return {
      text: `${change > 0 ? "▲" : "▼"} ${format(Math.abs(change))}`,
      tone: change < 0 === lowerIsBetter ? "good" : "bad",
    };
  }
}
