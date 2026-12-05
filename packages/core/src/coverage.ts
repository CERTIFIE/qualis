import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CoverageMeasures, FileCoverage } from "@qualis/schema";
import { toPosix } from "./paths.js";
import { mergeLine, createPathResolver } from "./coverage-formats/model.js";
import type { LineCoverage, CoverageData, CoverageImport } from "./coverage-formats/model.js";
import { parseLcov } from "./coverage-formats/lcov.js";
import { parseCobertura } from "./coverage-formats/cobertura.js";
import { parseOpenCover } from "./coverage-formats/opencover.js";
import { parseJacoco } from "./coverage-formats/jacoco.js";
import { parseGoCover, createGoResolver } from "./coverage-formats/go.js";
import { parseClover } from "./coverage-formats/clover.js";

export { parseClover } from "./coverage-formats/clover.js";
export { parseGoCover } from "./coverage-formats/go.js";
export { parseJacoco } from "./coverage-formats/jacoco.js";
export { parseOpenCover } from "./coverage-formats/opencover.js";
export { parseCobertura } from "./coverage-formats/cobertura.js";
export { parseXml } from "./coverage-formats/xml.js";
export { parseLcov } from "./coverage-formats/lcov.js";
export { createPathResolver } from "./coverage-formats/model.js";
export type { LineCoverage, CoverageData, CoverageImport } from "./coverage-formats/model.js";

type CoverageFormat = "lcov" | "go" | "opencover" | "jacoco" | "clover" | "cobertura";

/** Detects the format of a coverage report from its content. */
export function detectCoverageFormat(content: string): CoverageFormat {
  const text = content.trimStart();

  if (!text.startsWith("<")) {
    return /^mode:\s*(set|count|atomic)\b/.test(text) ? "go" : "lcov";
  }

  if (/<CoverageSession[\s>]/.test(text)) {
    return "opencover";
  }

  if (/<!DOCTYPE\s+report\b|<report[\s>]/.test(text) && !/<coverage[\s>]/.test(text)) {
    return "jacoco";
  }

  if (/<coverage[\s>][^]*?<project[\s>]/.test(text) && !/<packages[\s>]/.test(text)) {
    return "clover";
  }

  return "cobertura";
}

/** Reads coverage reports (LCOV, Cobertura, OpenCover, JaCoCo, Clover XML or Go profiles, detected from content). */
export async function importCoverage(reports: string[], baseDir: string, projectFiles: Set<string>): Promise<CoverageImport> {
  const resolvePath = createPathResolver(baseDir, projectFiles);
  const resolveGo = createGoResolver(baseDir, projectFiles);
  const data: CoverageData = new Map();
  const warnings: string[] = [];

  for (const report of reports) {
    let content: string;

    try {
      content = await readFile(report, "utf8");
    } catch (error) {
      warnings.push(`Cannot read coverage report ${report}: ${(error as Error).message}`);
      continue;
    }

    const reportDir = path.dirname(report);
    const format = detectCoverageFormat(content);
    let parsed: { sources: string[]; files: Map<string, Map<number, LineCoverage>> };

    try {
      if (format === "lcov") {
        parsed = { sources: [], files: parseLcov(content) };
      } else if (format === "go") {
        parsed = { sources: [], files: parseGoCover(content) };
      } else if (format === "opencover") {
        parsed = { sources: [], files: parseOpenCover(content) };
      } else if (format === "jacoco") {
        parsed = { sources: [], files: parseJacoco(content) };
      } else if (format === "clover") {
        parsed = { sources: [], files: parseClover(content) };
      } else {
        parsed = parseCobertura(content);
      }
    } catch (error) {
      warnings.push(`Cannot parse coverage report ${report}: ${(error as Error).message}`);
      continue;
    }

    const roots = [...parsed.sources.map((s) => path.resolve(reportDir, s)), reportDir];
    let unmatched = 0;

    for (const [reported, lines] of parsed.files) {
      const local = format === "go" && /^_(\/|[a-zA-Z]:[\\/])/.test(reported) ? reported.slice(1) : reported;
      const file = (format === "go" ? resolveGo(reported) : null) ?? resolvePath(local, roots);

      if (!file) {
        unmatched++;
        continue;
      }

      const target = data.get(file) ?? new Map();

      data.set(file, target);

      for (const [line, value] of lines) {
        mergeLine(target, line, value);
      }
    }

    if (unmatched > 0) {
      warnings.push(`${unmatched} file(s) of coverage report ${toPosix(path.relative(baseDir, report))} do not match analysed files`);
    }
  }

  return { data, warnings };
}

const percent = (part: number, total: number): number | null =>
  total === 0 ? null : Math.round((part / total) * 1000) / 10;

/** Aggregates coverage, optionally restricted to some lines per file. */
export function coverageMeasures(
  data: CoverageData,
  restrictTo?: Map<string, Set<number>>,
): CoverageMeasures | null {
  let linesToCover = 0;
  let coveredLines = 0;
  let conditionsToCover = 0;
  let coveredConditions = 0;

  for (const [file, lines] of data) {
    const allowed = restrictTo?.get(file);

    if (restrictTo && !allowed) {
      continue;
    }

    for (const [line, c] of lines) {
      if (allowed && !allowed.has(line)) {
        continue;
      }

      if (!c.branchOnly) {
        linesToCover++;

        if (c.hits > 0) {
          coveredLines++;
        }
      }

      conditionsToCover += c.conditions;
      coveredConditions += c.coveredConditions;
    }
  }

  if (data.size === 0) {
    return null;
  }

  return {
    linesToCover,
    coveredLines,
    uncoveredLines: linesToCover - coveredLines,
    conditionsToCover,
    coveredConditions,
    uncoveredConditions: conditionsToCover - coveredConditions,
    lineCoverage: percent(coveredLines, linesToCover),
    branchCoverage: percent(coveredConditions, conditionsToCover),
    coverage: percent(coveredLines + coveredConditions, linesToCover + conditionsToCover),
  };
}

export function fileCoverage(lines: Map<number, LineCoverage>): FileCoverage {
  const covered: number[] = [];
  const uncovered: number[] = [];
  const partial: { line: number; covered: number; total: number }[] = [];

  for (const [line, c] of [...lines].sort((a, b) => a[0] - b[0])) {
    // A branch-only line is no line to cover: only its conditions show (as partial).
    if (!c.branchOnly) {
      (c.hits > 0 ? covered : uncovered).push(line);
    }

    if (c.conditions > 0 && c.coveredConditions < c.conditions) {
      partial.push({ line, covered: c.coveredConditions, total: c.conditions });
    }
  }

  return { coveredLines: covered, uncoveredLines: uncovered, partialLines: partial };
}
