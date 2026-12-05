// Parser of LCOV coverage reports.
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";

/** Parses an LCOV tracefile (records SF, DA, BRDA, end_of_record). */
export function parseLcov(content: string): Map<string, Map<number, LineCoverage>> {
  const result = new Map<string, Map<number, LineCoverage>>();
  let current: Map<number, LineCoverage> | null = null;
  const branches = new Map<number, { total: number; covered: number }>();
  const flush = () => {
    if (!current) {
      return;
    }

    for (const [line, b] of branches) {
      const entry = current.get(line) ?? { hits: 0, conditions: 0, coveredConditions: 0, branchOnly: true };

      entry.conditions += b.total;
      entry.coveredConditions += b.covered;
      current.set(line, entry);
    }

    branches.clear();
  };

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();

    if (line.startsWith("SF:")) {
      flush();
      const file = line.slice(3);

      current = result.get(file) ?? new Map();
      result.set(file, current);
    } else if (line.startsWith("DA:") && current) {
      const [ln, hits] = line.slice(3).split(",");
      const n = Number(ln);

      if (n > 0) {
        mergeLine(current, n, { hits: Number(hits) || 0, conditions: 0, coveredConditions: 0 });
      }
    } else if (line.startsWith("BRDA:") && current) {
      const [ln, , , taken] = line.slice(5).split(",");
      const n = Number(ln);

      if (n > 0) {
        const b = branches.get(n) ?? { total: 0, covered: 0 };

        b.total++;

        if (taken !== "-" && Number(taken) > 0) {
          b.covered++;
        }

        branches.set(n, b);
      }
    } else if (line === "end_of_record") {
      flush();
      current = null;
    }
  }

  flush();

  return result;
}
