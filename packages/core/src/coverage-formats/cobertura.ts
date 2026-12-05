// Parser of Cobertura coverage reports.
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";
import { parseXml } from "./xml.js";

/** Parses a Cobertura XML report. Returns file paths as written in the report plus its source roots. */
export function parseCobertura(content: string): { sources: string[]; files: Map<string, Map<number, LineCoverage>> } {
  const doc = parseXml(content) as { coverage?: Record<string, any> };
  const root = doc.coverage;

  if (!root) {
    throw new Error("not a Cobertura report (missing <coverage>)");
  }

  const sources: string[] = (root["sources"]?.source ?? []).map((s: unknown) => String(s).trim()).filter(Boolean);
  const files = new Map<string, Map<number, LineCoverage>>();

  for (const pkg of root["packages"]?.package ?? []) {
    for (const cls of pkg.classes?.class ?? []) {
      const filename = String(cls.filename ?? "");

      if (!filename) {
        continue;
      }

      const lines = files.get(filename) ?? new Map<number, LineCoverage>();

      files.set(filename, lines);

      for (const l of cls.lines?.line ?? []) {
        const n = Number(l.number);

        if (!(n > 0)) {
          continue;
        }

        let conditions = 0;
        let covered = 0;

        if (String(l.branch) === "true") {
          const m = /\((\d+)\/(\d+)\)/.exec(String(l["condition-coverage"] ?? ""));

          if (m) {
            covered = Number(m[1]);
            conditions = Number(m[2]);
          }
        }

        mergeLine(lines, n, { hits: Number(l.hits) || 0, conditions, coveredConditions: covered });
      }
    }
  }

  return { sources, files };
}
