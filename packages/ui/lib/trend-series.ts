import { ChartNumbers, type ChartFormat } from "./chart-numbers";
import type { I18n } from "./i18n/i18n";
import { SmoothPath } from "./smooth-path";
import { Trend } from "./trend";
import type { TrendPoint } from "@/types/trend-point";

/** Which direction of change is an improvement; null for neither. */
export type Better = "lower" | "higher" | null;

/** The analyses a trend chart draws, with their places and the texts that say them. There is at least one. */
export class TrendSeries {
  /** At most this many points: the latest analyses. */
  private static readonly LIMIT = 30;

  readonly points: readonly TrendPoint[];
  readonly last: number;
  /** Every value is the same. */
  readonly flat: boolean;
  private readonly kind: ChartFormat;
  private readonly i18n: I18n;
  private readonly places: ReadonlyArray<readonly [x: number, y: number]>;
  /** The curve through the points, as an SVG path. */
  readonly line: string;

  constructor(points: readonly TrendPoint[], kind: ChartFormat, i18n: I18n) {
    this.points = points.slice(-TrendSeries.LIMIT);
    this.last = this.points.length - 1;
    this.kind = kind;
    this.i18n = i18n;
    const { pts, flat } = Trend.geometry(this.points.map((p) => p.value));

    this.places = pts;
    this.flat = flat;
    this.line = SmoothPath.through(pts);
  }

  /** Indices labelled under the large chart: every point when few, otherwise first, last and evenly spaced ones. */
  static labelled(this: void, n: number, max: number): number[] {
    if (n <= max) {
      return [...Array(n).keys()];
    }

    const step = (n - 1) / (max - 1);

    return Array.from({ length: max }, (_, k) => Math.round(k * step));
  }

  /** The highest and the lowest value, written. */
  get range(): { highest: string; lowest: string } {
    const values = this.points.map((p) => p.value);

    return { highest: this.write(Math.max(...values)), lowest: this.write(Math.min(...values)) };
  }

  /** The index of an analysis that exists: the closest to the one given. */
  clamp(index: number): number {
    return Math.max(0, Math.min(this.last, index));
  }

  /** How far from the left an analysis is, 0–100. */
  x(index: number): number {
    return this.places[index]?.[0] ?? 0;
  }

  /** The place of an analysis in the plot. */
  place(index: number): { left: string; top: string } {
    const top = ((this.places[index]?.[1] ?? 0) / Trend.HEIGHT) * 100;

    return { left: `${this.x(index)}%`, top: `${top}%` };
  }

  value(index: number): string {
    return this.write(this.points[index]?.value ?? 0);
  }

  day(index: number): string {
    const point = this.points[index];

    return point ? this.i18n.format.day(point.date) : "";
  }

  /** An analysis in words: `10 Nov: 12`. */
  text(index: number): string {
    return this.i18n.t("trend.point", { day: this.day(index), value: this.value(index) });
  }

  /** What the chart shows, for screen readers. */
  summary(label: string): string {
    const { last } = this;
    const { t } = this.i18n;
    const count = last + 1;
    const [value, day] = [this.value(0), this.day(0)];

    if (last === 0) {
      return t("trend.summaryOfOne", { label, value, day });
    }

    return this.flat
      ? t("trend.summaryFlat", { label, count, value, day, lastDay: this.day(last) })
      : t("trend.summary", { label, count, value, day, last: this.value(last), lastDay: this.day(last) });
  }

  /** The change from the previous analysis, and whether it is an improvement. */
  change(index: number, better: Better): { text: string; tone: "flat" | "good" | "bad" } {
    const { t } = this.i18n;
    const [previous, current] = [this.points[index - 1], this.points[index]];

    if (!previous || !current) {
      return { text: t("trend.first"), tone: "flat" };
    }

    const difference = current.value - previous.value;

    if (difference === 0) {
      return { text: t("trend.same"), tone: "flat" };
    }

    const amount = this.write(Math.abs(Math.round(difference * 10) / 10));
    const text = t(difference > 0 ? "trend.up" : "trend.down", { amount });

    if (!better) {
      return { text, tone: "flat" };
    }

    return { text, tone: difference < 0 === (better === "lower") ? "good" : "bad" };
  }

  private write(value: number): string {
    return new ChartNumbers(this.i18n).write(this.kind, value);
  }
}
