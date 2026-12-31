import type { Report } from "@qualis/schema";

/** A project of a solution after its analysis, or with its latest report. */
export interface MemberResult {
  /** Folder relative to the solution root. */
  path: string;
  name: string;
  /** Null when it could not be analysed or read; `error` says why. */
  report: Report | null;
  /** Its report files, as the messages name them. */
  written: string[];
  error?: string;
}
