/** The points of a trend chart, in the units of its viewBox. */
export interface TrendGeometry {
  /** Oldest first. */
  pts: Array<[x: number, y: number]>;
  /** Every value is the same: the chart draws a level line at mid-height, without the area. */
  flat: boolean;
}
