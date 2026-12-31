/** An analysis in a trend chart. */
export interface TrendPoint {
  /** ISO timestamp of the analysis. */
  date: string;
  value: number;
  /** The quality gate of this analysis failed (marked on the large chart). */
  failed?: boolean;
}
