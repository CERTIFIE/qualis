/** Coverage of one line: execution count and branch conditions. */
export interface LineCoverage {
  hits: number;
  conditions: number;
  coveredConditions: number;
  /**
   * The report has branches on this line but no line data (an LCOV `BRDA` without `DA`, an OpenCover branch point
   * without a sequence point): its conditions count, the line itself is not a line to cover.
   */
  branchOnly?: true;
}

/** The coverage of the lines of one file, by 1-based line. */
export type FileLines = Map<number, LineCoverage>;

/** Coverage per project file (relative path) and per line. */
export type CoverageData = Map<string, FileLines>;
