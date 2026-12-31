/** Props of CoverageCell. */
export interface CoverageCellProps {
  /** Null without lines to cover. */
  pct: number | null;
  /** No coverage report mentions the file. */
  notInReports?: boolean;
  /** The file is left out of the coverage. */
  excluded?: boolean;
}
