import type { DuplicationGroup } from "@qualis/schema";

/** The duplicated blocks found, and the duplicated lines of each file. */
export interface DuplicationResult {
  groups: DuplicationGroup[];
  /** Duplicated line numbers per file. */
  duplicatedLines: Map<string, Set<number>>;
}
