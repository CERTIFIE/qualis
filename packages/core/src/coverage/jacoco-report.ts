import { Strings } from "../strings.js";
import { CoverageLines } from "./coverage-lines.js";
import type { FileLines, LineCoverage } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";
import { XmlNode } from "./xml-node.js";

/**
 * A JaCoCo XML report (`jacoco.xml`, Gradle's `jacocoTestReport.xml`). Files are reported as
 * `package/SourceFile.java`; a line is to cover when it has instructions (`mi` + `ci`), covered when one ran
 * (`ci` > 0), and its branches (`mb` + `cb`) are its conditions.
 */
export class JacocoReport {
  private readonly files = new Map<string, FileLines>();

  private constructor() {}

  static parse(content: string): ParsedCoverage {
    const root = XmlNode.parse(content).child("report");

    if (!root.exists) {
      throw new Error("not a JaCoCo report (missing <report>)");
    }

    const report = new JacocoReport();

    report.visit(root);

    return { sources: [], files: report.files };
  }

  /** A report or a group: its groups, and the source files of its packages. */
  private visit(node: XmlNode): void {
    for (const group of node.children("group")) {
      this.visit(group);
    }

    for (const pkg of node.children("package")) {
      const dir = Strings.trimChar(pkg.text("name").replaceAll("\\", "/"), "/", { start: false });

      for (const source of pkg.children("sourcefile")) {
        const name = source.text("name");

        if (name) {
          JacocoReport.readLines(CoverageLines.of(this.files, dir ? `${dir}/${name}` : name), source.children("line"));
        }
      }
    }
  }

  private static readLines(lines: FileLines, entries: XmlNode[]): void {
    for (const l of entries) {
      const n = l.number("nr");
      const missed = l.number("mi");
      const covered = l.number("ci");
      const branches = l.number("mb") + l.number("cb");

      if (n <= 0 || missed + covered + branches === 0) {
        continue;
      }

      const value: LineCoverage = {
        hits: covered > 0 ? 1 : 0,
        conditions: branches,
        coveredConditions: l.number("cb"),
      };

      if (missed + covered === 0) {
        value.branchOnly = true;
      }

      CoverageLines.merge(lines, n, value);
    }
  }
}
