import type { CoverageData } from "./line-coverage.js";

/** The coverage of the project's files read from its reports, with what could not be read. */
export interface CoverageImportResult {
  data: CoverageData;
  warnings: string[];
}
