import type { TrendGeometry } from "@/types/trend-geometry";

/** Geometry and series of the trend charts, without React. */
export class Trend {
  /** Height of the chart's viewBox; the width is always 100. */
  static readonly HEIGHT = 40;

  /**
   * Places the values in a 100 × HEIGHT box. The vertical domain fits the values (min–max plus 15 % padding), so small
   * changes stay visible; a flat series sits at mid-height instead of hugging an edge above a solid block.
   */
  static geometry(values: readonly number[]): TrendGeometry {
    const last = values.length - 1;
    const x = (i: number) => (last > 0 ? (i / last) * 100 : 50);
    const low = Math.min(...values);
    const high = Math.max(...values);

    if (!values.length || high === low) {
      return { pts: values.map((_, i) => [x(i), Trend.HEIGHT / 2]), flat: true };
    }

    const pad = (high - low) * 0.15;
    const from = low - pad;
    const to = high + pad;
    const y = (value: number) => 3 + (1 - (value - from) / (to - from)) * (Trend.HEIGHT - 6);

    return { pts: values.map((value, i) => [x(i), y(value)]), flat: false };
  }

  /**
   * One point per analysis, oldest first, valued with the running total of analyses: analyses on the same day stay
   * separate points instead of collapsing into one.
   */
  static analysesOverTime(dates: readonly string[]): Array<{ date: string; value: number }> {
    return [...dates].sort((a, b) => a.localeCompare(b)).map((date, i) => ({ date, value: i + 1 }));
  }
}
