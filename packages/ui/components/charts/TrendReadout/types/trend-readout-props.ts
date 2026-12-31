import type { Better, TrendSeries } from "@/lib/trend-series";

/** Props of TrendReadout. */
export interface TrendReadoutProps {
  series: TrendSeries;
  /** The analysis read. */
  index: number;
  better: Better;
}
