import { CoverageLines } from "./coverage-lines.js";
import type { FileLines } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";
import { XmlNode } from "./xml-node.js";

/**
 * An OpenCover XML report (also written by coverlet with `Format=opencover`). A sequence point marks the lines from
 * `sl` to `el` with its visit count `vc`; each branch point is one condition of its line `sl`, covered when visited.
 */
export class OpenCoverReport {
  private readonly files = new Map<string, FileLines>();

  private constructor() {}

  static parse(content: string): ParsedCoverage {
    const session = XmlNode.parse(content).child("CoverageSession");

    if (!session.exists) {
      throw new Error("not an OpenCover report (missing <CoverageSession>)");
    }

    const report = new OpenCoverReport();

    for (const module of session.child("Modules").children("Module")) {
      if (!module.child("skippedDueTo").exists) {
        report.readModule(module);
      }
    }

    return { sources: [], files: report.files };
  }

  private readModule(module: XmlNode): void {
    const paths = new Map(
      module
        .child("Files")
        .children("File")
        .map((f) => [f.text("uid"), f.text("fullPath")]),
    );
    const linesOf = (fileId: string) => {
      const file = paths.get(fileId);

      return file ? CoverageLines.of(this.files, file) : undefined;
    };

    for (const method of module
      .child("Classes")
      .children("Class")
      .flatMap((c) => c.child("Methods").children("Method"))) {
      for (const sp of method.child("SequencePoints").children("SequencePoint")) {
        const start = sp.number("sl");
        const end = Math.max(start, sp.number("el") || start);
        const lines = linesOf(sp.text("fileid"));

        if (lines && start > 0) {
          CoverageLines.block(lines, start, end, sp.number("vc"));
        }
      }

      for (const b of OpenCoverReport.branches(method)) {
        const lines = linesOf(b.fileId);

        if (lines) {
          CoverageLines.branches(lines, b.line, b.total, b.covered);
        }
      }
    }
  }

  /** The branch points of a method, counted per file and line. */
  private static branches(method: XmlNode) {
    const branches = new Map<string, { total: number; covered: number; line: number; fileId: string }>();

    for (const bp of method.child("BranchPoints").children("BranchPoint")) {
      const line = bp.number("sl");

      if (line <= 0) {
        continue;
      }

      const key = `${bp.text("fileid")}:${line}`;
      const b = branches.get(key) ?? { total: 0, covered: 0, line, fileId: bp.text("fileid") };

      b.total++;
      b.covered += bp.number("vc") > 0 ? 1 : 0;
      branches.set(key, b);
    }

    return branches.values();
  }
}
