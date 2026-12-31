import type { ReactNode } from "react";
import type { Icon } from "@/lib/icons";
import type { ChartFormat } from "@/lib/chart-numbers";
import type { Delta } from "@/types/delta";
import type { TrendPoint } from "@/types/trend-point";

/** Props of Tile. */
export interface TileProps {
  icon: Icon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href?: string;
  delta?: Delta | null;
  /** History under the number, oldest first. */
  trend?: TrendPoint[] | undefined;
  trendFormat?: ChartFormat;
  /** Which direction of change is an improvement, for the colour of the change in the read-out. */
  better?: "lower" | "higher" | null;
  /** Another compact visual under the number (meters), instead of a trend. */
  visual?: ReactNode;
}
