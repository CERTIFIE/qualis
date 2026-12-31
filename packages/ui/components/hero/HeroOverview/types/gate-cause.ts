import type { Issue } from "@qualis/schema";

/** What makes a condition of the quality gate fail: some issues, or the files whose lines the tests do not run. */
export interface GateCause {
  issues: Issue[];
  files: Array<{ path: string; lines: number[] }>;
}
