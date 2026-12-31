import { CoverageLines } from "./coverage-lines.js";
import type { FileLines } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";
import { XmlNode } from "./xml-node.js";

/** A Cobertura XML report: file paths as the report writes them, with its source roots. */
export class CoberturaReport {
  static parse(content: string): ParsedCoverage {
    const root = XmlNode.parse(content).child("coverage");

    if (!root.exists) {
      throw new Error("not a Cobertura report (missing <coverage>)");
    }

    const sources = root
      .child("sources")
      .children("source")
      .map((s) => s.text().trim())
      .filter(Boolean);
    const files = new Map<string, FileLines>();

    for (const cls of root
      .child("packages")
      .children("package")
      .flatMap((p) => p.child("classes").children("class"))) {
      const filename = cls.text("filename");

      if (filename) {
        CoberturaReport.readLines(CoverageLines.of(files, filename), cls.child("lines").children("line"));
      }
    }

    return { sources, files };
  }

  /** The lines of a class: hits, and the conditions of a branch line (`condition-coverage="50% (1/2)"`). */
  private static readLines(lines: FileLines, entries: XmlNode[]): void {
    for (const l of entries) {
      const n = l.number("number");

      if (n <= 0) {
        continue;
      }

      const m = l.text("branch") === "true" ? /\((\d+)\/(\d+)\)/.exec(l.text("condition-coverage")) : null;

      CoverageLines.merge(lines, n, {
        hits: l.number("hits"),
        conditions: m ? Number(m[2]) : 0,
        coveredConditions: m ? Number(m[1]) : 0,
      });
    }
  }
}
