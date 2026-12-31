/** The parameters of the address of the Overview. */
export interface OverviewQuery {
  /** The analysis, when it is not the latest. */
  a: string | undefined;
  /** `new` or `overall`. */
  scope: string | undefined;
  /** The metric of the hotspots. */
  hs: string | undefined;
  /** The metric of the history. */
  hm: string | undefined;
  /** The part shown, where the look has them one at a time. */
  tab?: string | undefined;
  /** The issue whose details are shown. */
  issue?: string | undefined;
}
