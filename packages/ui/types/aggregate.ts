/** The measures of a group of files. */
export interface Aggregate {
  files: number;
  ncloc: number;
  complexity: number;
  cognitive: number;
  /** The lowest maintainability index; null when no file has one. */
  minMaintainability: number | null;
  covered: number;
  coverable: number;
  /** Files that no coverage report mentions. */
  notInReports: number;
  duplicatedLines: number;
  issues: number;
  debt: number;
}
