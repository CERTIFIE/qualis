// Coverage data model shared by the report parsers, and the resolver of report paths to project files.
import path from "node:path";
import { relativeTo } from "../paths.js";

/** Coverage of one line: execution count and branch conditions. */
export interface LineCoverage {
  hits: number;
  conditions: number;
  coveredConditions: number;
  /**
   * The report has branches on this line but no line data (an LCOV `BRDA` without `DA`, an OpenCover branch point
   * without a sequence point): its conditions count, the line itself is not a line to cover.
   */
  branchOnly?: true;
}

/** Coverage per project file (relative path) and per line. */
export type CoverageData = Map<string, Map<number, LineCoverage>>;

export interface CoverageImport {
  data: CoverageData;
  warnings: string[];
}

export function mergeLine(target: Map<number, LineCoverage>, line: number, value: LineCoverage): void {
  const existing = target.get(line);

  if (!existing) {
    target.set(line, { ...value });

    return;
  }

  if (!value.branchOnly) {
    delete existing.branchOnly;
  }

  existing.hits += value.hits;
  existing.conditions = Math.max(existing.conditions, value.conditions);
  existing.coveredConditions = Math.max(existing.coveredConditions, value.coveredConditions);
}

/**
 * Maps a path found in a coverage report to a project file. Tries the project
 * root, the report directory and any source roots, then a unique suffix match.
 */
export function createPathResolver(baseDir: string, projectFiles: Set<string>) {
  const bySuffix = new Map<string, string[]>();

  for (const file of projectFiles) {
    const name = file.slice(file.lastIndexOf("/") + 1);
    const list = bySuffix.get(name) ?? [];

    list.push(file);
    bySuffix.set(name, list);
  }

  return (reported: string, roots: string[]): string | null => {
    const normalized = reported.replace(/\\/g, "/");
    const candidates = path.isAbsolute(reported) || /^[a-zA-Z]:\//.test(normalized)
      ? [reported]
      : [...roots, baseDir].map((root) => path.resolve(root, reported));

    for (const candidate of candidates) {
      const rel = relativeTo(baseDir, candidate);

      if (rel && projectFiles.has(rel)) {
        return rel;
      }
    }

    // Reports produced on another machine or in a container: match by suffix.
    const name = normalized.slice(normalized.lastIndexOf("/") + 1);
    // A relative path shorter than the project path (JaCoCo's `package/File.java`) matches the end of a project file.
    const matches = (bySuffix.get(name) ?? []).filter(
      (f) => normalized.endsWith(`/${f}`) || normalized === f || f.endsWith(`/${normalized}`),
    );

    return matches.length === 1 ? matches[0]! : null;
  };
}
