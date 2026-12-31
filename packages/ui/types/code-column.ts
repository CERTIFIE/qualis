import type { TreeRow } from "@/types/tree-row";

export type CodeSort = "name" | "ncloc" | "complexity" | "cognitive" | "mi" | "coverage" | "dup" | "issues" | "debt";

/** A column of the code screen, which can be sorted by it. */
export interface CodeColumn {
  sort: CodeSort;
  /** A low value is the interesting one: the first click sorts from the lowest. */
  ascendingFirst?: boolean;
  value: (row: TreeRow) => number | string;
}
