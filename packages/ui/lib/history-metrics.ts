import type { ChartFormat } from "./chart-numbers";
import type { HistoryPoint } from "@/types/history-point";
import type { Better } from "./trend-series";

export type HistoryMetric = "issues" | "coverage" | "debt" | "loc";

/** The metrics the Activity card can chart. */
export class HistoryMetrics {
  static readonly ALL: Readonly<Record<HistoryMetric, { kind: ChartFormat; better: Better }>> = {
    issues: { kind: "int", better: "lower" },
    coverage: { kind: "pct", better: "higher" },
    debt: { kind: "debt", better: "lower" },
    loc: { kind: "int", better: null },
  };

  static readonly NAMES: readonly HistoryMetric[] = ["issues", "coverage", "debt", "loc"];

  /** The metric of that name; the issues when there is none. */
  static named(name: string | undefined): HistoryMetric {
    const isMetric = (text: string): text is HistoryMetric => Object.hasOwn(HistoryMetrics.ALL, text);

    return name !== undefined && isMetric(name) ? name : "issues";
  }

  /** The value of a metric in an analysis; 0 when it was not measured. */
  static value(metric: HistoryMetric, point: HistoryPoint): number {
    return point[metric] ?? 0;
  }
}
