import type { RefObject } from "react";
import type { Better, TrendSeries } from "@/lib/trend-series";

/** Props of TrendPlot. */
export interface TrendPlotProps {
  /** The box of the plot, to know which analysis is under the pointer. */
  ref: RefObject<HTMLDivElement | null>;
  series: TrendSeries;
  /** The analysis read; null when none is. */
  index: number | null;
  better: Better;
  big: boolean;
  inCard: boolean;
}
