// Parser of JaCoCo coverage reports.
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";
import { parseXml } from "./xml.js";

/**
 * Parses a JaCoCo XML report (`jacoco.xml`, Gradle's `jacocoTestReport.xml`). Files are reported as
 * `package/SourceFile.java`; a line is to cover when it has instructions (`mi` + `ci`), covered when one ran
 * (`ci` > 0), and its branches (`mb` + `cb`) are its conditions.
 */
export function parseJacoco(content: string): Map<string, Map<number, LineCoverage>> {
  const doc = parseXml(content) as { report?: Record<string, any> };
  const report = doc.report;

  if (!report) {
    throw new Error("not a JaCoCo report (missing <report>)");
  }

  const files = new Map<string, Map<number, LineCoverage>>();
  const visit = (node: Record<string, any>) => {
    for (const group of node.group ?? []) {
      visit(group);
    }

    for (const pkg of node.package ?? []) {
      const dir = String(pkg.name ?? "").replace(/\\/g, "/").replace(/\/+$/, "");

      for (const source of pkg.sourcefile ?? []) {
        const name = String(source.name ?? "");

        if (!name) {
          continue;
        }

        const file = dir ? `${dir}/${name}` : name;
        const lines = files.get(file) ?? new Map<number, LineCoverage>();

        files.set(file, lines);

        for (const l of source.line ?? []) {
          const n = Number(l.nr);
          const missed = Number(l.mi) || 0;
          const covered = Number(l.ci) || 0;
          const branches = (Number(l.mb) || 0) + (Number(l.cb) || 0);

          if (!(n > 0) || missed + covered + branches === 0) {
            continue;
          }

          const value: LineCoverage = { hits: covered > 0 ? 1 : 0, conditions: branches, coveredConditions: Number(l.cb) || 0 };

          if (missed + covered === 0) {
            value.branchOnly = true;
          }

          mergeLine(lines, n, value);
        }
      }
    }
  };

  visit(report);

  return files;
}
