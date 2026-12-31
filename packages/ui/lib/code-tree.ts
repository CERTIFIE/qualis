import type { FileReport } from "@qualis/schema";
import type { Aggregate } from "@/types/aggregate";
import type { TreeRow } from "@/types/tree-row";

/** The files of a report as folders, with their measures added up. */
export class CodeTree {
  static aggregate(files: readonly FileReport[]): Aggregate {
    const sum = (value: (f: FileReport) => number) => files.reduce((total, f) => total + value(f), 0);
    const indexes = files.flatMap((f) => f.measures.maintainabilityIndex ?? []);
    const covered = sum((f) => f.coverage?.coveredLines.length ?? 0);

    return {
      files: files.length,
      ncloc: sum((f) => f.measures.ncloc),
      complexity: sum((f) => f.measures.complexity),
      cognitive: sum((f) => f.measures.cognitiveComplexity),
      minMaintainability: indexes.length ? indexes.reduce((a, b) => Math.min(a, b)) : null,
      covered,
      coverable: covered + sum((f) => f.coverage?.uncoveredLines.length ?? 0),
      notInReports: files.filter((f) => f.coverage?.notInReports).length,
      duplicatedLines: sum((f) => f.measures.duplicatedLines),
      issues: sum((f) => f.measures.issues),
      debt: sum((f) => f.measures.technicalDebtMinutes),
    };
  }

  static coverage(a: Aggregate): number | null {
    return a.coverable ? (a.covered / a.coverable) * 100 : null;
  }

  /** Children of a directory; chains of single sub-directories are collapsed (`a/b/c`). */
  static rows(files: readonly FileReport[], dir: string): TreeRow[] {
    const prefix = dir ? `${dir}/` : "";
    const groups = new Map<string, FileReport[]>();

    for (const file of files) {
      if (file.path.startsWith(prefix)) {
        const [name = ""] = file.path.slice(prefix.length).split("/");

        const group = groups.get(name);

        if (group) {
          group.push(file);
        } else {
          groups.set(name, [file]);
        }
      }
    }

    return [...groups].map(([name, group]) => CodeTree.row(prefix, name, group));
  }

  private static row(prefix: string, name: string, files: FileReport[]): TreeRow {
    const agg = CodeTree.aggregate(files);
    const file = files.find((f) => f.path === prefix + name);

    if (file) {
      return { name, path: prefix + name, dir: false, file, agg };
    }

    const chain = CodeTree.chain(files, prefix + name);

    return { name: name + chain, path: prefix + name + chain, dir: true, agg };
  }

  /** The sub-directories below `path` that are alone in theirs: `/b/c`, or nothing. */
  private static chain(files: readonly FileReport[], path: string): string {
    const names = new Set(
      files.map((f) => {
        const [first = "", ...deeper] = f.path.slice(path.length + 1).split("/");

        return deeper.length ? first : null;
      }),
    );
    const [only] = names;

    if (names.size !== 1 || !only) {
      return "";
    }

    const below = CodeTree.chain(files, `${path}/${only}`);

    return `/${only}${below}`;
  }
}
