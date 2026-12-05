// Parser of OpenCover coverage reports.
import { mergeLine } from "./model.js";
import type { LineCoverage } from "./model.js";
import { parseXml } from "./xml.js";

/**
 * Parses an OpenCover XML report (also produced by coverlet with `Format=opencover`).
 * A sequence point marks the lines from `sl` to `el` with its visit count `vc`; each
 * branch point is one condition of its line `sl`, covered when visited.
 */
export function parseOpenCover(content: string): Map<string, Map<number, LineCoverage>> {
  const doc = parseXml(content) as { CoverageSession?: Record<string, any> };
  const session = doc.CoverageSession;

  if (!session) {
    throw new Error("not an OpenCover report (missing <CoverageSession>)");
  }

  const files = new Map<string, Map<number, LineCoverage>>();

  for (const module of session["Modules"]?.Module ?? []) {
    if (module.skippedDueTo) {
      continue;
    }

    const paths = new Map<string, string>();

    for (const file of module.Files?.File ?? []) {
      paths.set(String(file.uid), String(file.fullPath));
    }

    const linesOf = (fileId: unknown) => {
      const path = paths.get(String(fileId));

      if (!path) {
        return undefined;
      }

      let lines = files.get(path);

      if (!lines) {
        files.set(path, (lines = new Map()));
      }

      return lines;
    };

    for (const cls of module.Classes?.Class ?? []) {
      for (const method of cls.Methods?.Method ?? []) {
        const branches = new Map<string, { total: number; covered: number; line: number; fileId: string }>();

        for (const bp of method.BranchPoints?.BranchPoint ?? []) {
          const line = Number(bp.sl);

          if (!(line > 0)) {
            continue;
          }

          const key = `${bp.fileid}:${line}`;
          const b = branches.get(key) ?? { total: 0, covered: 0, line, fileId: String(bp.fileid) };

          b.total++;

          if (Number(bp.vc) > 0) {
            b.covered++;
          }

          branches.set(key, b);
        }

        for (const sp of method.SequencePoints?.SequencePoint ?? []) {
          const start = Number(sp.sl);
          const end = Math.max(start, Number(sp.el) || start);
          const lines = linesOf(sp.fileid);

          if (!lines || !(start > 0)) {
            continue;
          }

          for (let line = start; line <= end; line++) {
            mergeLine(lines, line, { hits: Number(sp.vc) || 0, conditions: 0, coveredConditions: 0 });
          }
        }

        for (const b of branches.values()) {
          const lines = linesOf(b.fileId);

          if (!lines) {
            continue;
          }

          const entry = lines.get(b.line) ?? { hits: 0, conditions: 0, coveredConditions: 0, branchOnly: true };

          entry.conditions = Math.max(entry.conditions, b.total);
          entry.coveredConditions = Math.max(entry.coveredConditions, b.covered);
          lines.set(b.line, entry);
        }
      }
    }
  }

  return files;
}
