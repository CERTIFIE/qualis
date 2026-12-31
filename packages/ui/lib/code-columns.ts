import type { CodeColumn, CodeSort } from "@/types/code-column";
import { CodeTree } from "./code-tree";
import type { TreeRow } from "@/types/tree-row";

/** The columns of the code screen, and the orders they give. */
export class CodeColumns {
  /** Where rows without a value go: after every index and percentage. */
  private static readonly LAST = 999;

  static readonly ALL: readonly CodeColumn[] = [
    { sort: "name", ascendingFirst: true, value: (r) => r.name.toLowerCase() },
    { sort: "ncloc", value: (r) => r.agg.ncloc },
    { sort: "complexity", value: (r) => r.agg.complexity },
    { sort: "cognitive", value: (r) => r.agg.cognitive },
    {
      sort: "mi",

      ascendingFirst: true,
      value: (r) => r.agg.minMaintainability ?? CodeColumns.LAST,
    },
    {
      sort: "coverage",

      ascendingFirst: true,
      value: (r) => CodeTree.coverage(r.agg) ?? CodeColumns.LAST,
    },
    { sort: "dup", value: (r) => r.agg.duplicatedLines },
    { sort: "issues", value: (r) => r.agg.issues },
    { sort: "debt", value: (r) => r.agg.debt },
  ];

  /** The column of that name, or of the default when there is none. */
  static named(sort: string | undefined, fallback: CodeSort): CodeColumn {
    const find = (name: string | undefined) => CodeColumns.ALL.find((c) => c.sort === name);
    const column = find(sort) ?? find(fallback);

    if (!column) {
      throw new Error(`No column ${fallback}`);
    }

    return column;
  }

  static compare(a: TreeRow, b: TreeRow, { value }: CodeColumn): number {
    const [x, y] = [value(a), value(b)];

    return typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
  }
}
