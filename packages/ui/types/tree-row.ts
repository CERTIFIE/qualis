import type { FileReport } from "@qualis/schema";
import type { Aggregate } from "@/types/aggregate";

/** A folder or a file of the code screen, with the measures of what it holds. */
export interface TreeRow {
  name: string;
  path: string;
  dir: boolean;
  /** The file of the row; none for a folder. */
  file?: FileReport;
  agg: Aggregate;
}
