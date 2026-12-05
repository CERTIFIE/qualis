// Parser of Clover coverage reports.
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";
import { parseXml } from "./xml.js";

/**
 * Parses a Clover XML report (OpenClover, PHPUnit `--coverage-clover`, Istanbul's `clover.xml`). `stmt` lines are
 * lines to cover; `method` lines (declarations) are not. A `cond` line from OpenClover is one branch with two
 * conditions (true and false) covered by `truecount` and `falsecount`; Istanbul writes one `cond` line per line,
 * with a `count`, where `truecount` and `falsecount` are its covered and uncovered branches.
 */
export function parseClover(content: string): Map<string, Map<number, LineCoverage>> {
  const doc = parseXml(content) as { coverage?: Record<string, any> };
  const projects = [doc.coverage?.["project"]].flat().filter(Boolean) as Record<string, any>[];

  if (projects.length === 0) {
    throw new Error("not a Clover report (missing <coverage><project>)");
  }

  const files = new Map<string, Map<number, LineCoverage>>();
  const readFileNode = (file: Record<string, any>) => {
    const name = String(file.path ?? file.name ?? "");

    if (!name) {
      return;
    }

    const lines = files.get(name) ?? new Map<number, LineCoverage>();

    files.set(name, lines);
    const branches = new Map<number, { total: number; covered: number }>();

    for (const l of file.line ?? []) {
      const n = Number(l.num);

      if (!(n > 0)) {
        continue;
      }

      const type = String(l.type ?? "stmt");

      if (type === "stmt") {
        mergeLine(lines, n, { hits: Number(l.count) || 0, conditions: 0, coveredConditions: 0 });
      } else if (type === "cond") {
        const t = Number(l.truecount) || 0;
        const f = Number(l.falsecount) || 0;

        if (l.count !== undefined) {
          mergeLine(lines, n, { hits: Number(l.count) || 0, conditions: t + f, coveredConditions: t });
        } else {
          const b = branches.get(n) ?? { total: 0, covered: 0 };

          b.total += 2;
          b.covered += (t > 0 ? 1 : 0) + (f > 0 ? 1 : 0);
          branches.set(n, b);
        }
      }
    }

    for (const [n, b] of branches) {
      const entry = lines.get(n) ?? { hits: 0, conditions: 0, coveredConditions: 0, branchOnly: true };

      entry.conditions = Math.max(entry.conditions, b.total);
      entry.coveredConditions = Math.max(entry.coveredConditions, b.covered);
      lines.set(n, entry);
    }
  };

  for (const project of projects) {
    for (const file of project.file ?? []) {
      readFileNode(file);
    }

    for (const pkg of project.package ?? []) {
      for (const file of pkg.file ?? []) {
        readFileNode(file);
      }
    }
  }

  return files;
}
