"use client";

import type { TrendChartProps } from "./types/trend-chart-props";
import { AreaTrend } from "./components/AreaTrend";

/**
 * The one entry point for history charts (Issues and Lines of code tiles, the Projects analyses tile and the
 * Activity card): swapping the chart type means changing this component only. It draws a soft area sparkline.
 */
export function TrendChart(props: TrendChartProps) {
  return <AreaTrend {...props} />;
}
