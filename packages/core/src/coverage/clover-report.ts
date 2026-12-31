import { CoverageLines } from "./coverage-lines.js";
import type { FileLines } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";
import { XmlNode } from "./xml-node.js";

/**
 * A Clover XML report (OpenClover, PHPUnit `--coverage-clover`, Istanbul's `clover.xml`). `stmt` lines are lines to
 * cover; `method` lines (declarations) are not. A `cond` line from OpenClover is one branch with two conditions (true
 * and false) covered by `truecount` and `falsecount`; Istanbul writes one `cond` line per line, with a `count`, where
 * `truecount` and `falsecount` are its covered and uncovered branches.
 */
export class CloverReport {
  static parse(content: string): ParsedCoverage {
    const projects = XmlNode.parse(content).child("coverage").children("project");

    if (projects.length === 0) {
      throw new Error("not a Clover report (missing <coverage><project>)");
    }

    const files = new Map<string, FileLines>();
    const fileNodes = projects.flatMap((p) => [
      ...p.children("file"),
      ...p.children("package").flatMap((pkg) => pkg.children("file")),
    ]);

    for (const file of fileNodes) {
      const name = file.text("path") || file.text("name");

      if (name) {
        CloverReport.readLines(CoverageLines.of(files, name), file.children("line"));
      }
    }

    return { sources: [], files };
  }

  private static readLines(lines: FileLines, entries: XmlNode[]): void {
    const branches = new Map<number, { total: number; covered: number }>();

    for (const l of entries) {
      const n = l.number("num");
      const type = l.text("type") || "stmt";

      if (n <= 0) {
        continue;
      }

      if (type === "stmt") {
        CoverageLines.merge(lines, n, { hits: l.number("count"), conditions: 0, coveredConditions: 0 });
      } else if (type === "cond") {
        CloverReport.condition(lines, branches, n, l);
      }
    }

    for (const [n, b] of branches) {
      CoverageLines.branches(lines, n, b.total, b.covered);
    }
  }

  /** A `cond` line: Istanbul's (with a count) is a line with branches, OpenClover's one branch of two conditions. */
  private static condition(
    lines: FileLines,
    branches: Map<number, { total: number; covered: number }>,
    n: number,
    l: XmlNode,
  ): void {
    const t = l.number("truecount");
    const f = l.number("falsecount");

    if (l.child("count").exists) {
      CoverageLines.merge(lines, n, { hits: l.number("count"), conditions: t + f, coveredConditions: t });

      return;
    }

    const b = branches.get(n) ?? { total: 0, covered: 0 };

    b.total += 2;
    b.covered += (t > 0 ? 1 : 0) + (f > 0 ? 1 : 0);
    branches.set(n, b);
  }
}
