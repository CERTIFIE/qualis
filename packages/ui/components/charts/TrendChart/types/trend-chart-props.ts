import type { ChartFormat } from "@/lib/chart-numbers";
import type { TrendPoint } from "@/types/trend-point";
import type { Better } from "@/lib/trend-series";

/** Props of TrendChart. */
export interface TrendChartProps {
  points: TrendPoint[];
  format: ChartFormat;
  label: string;
  /** Which direction of change is an improvement; null for a neutral colour. */
  better?: Better;
  /** The large chart of the Activity card: with the dates and the failed quality gates. */
  big?: boolean;
  /** The chart at the bottom of a project card: a little taller than the one of a tile. */
  inCard?: boolean;
}
