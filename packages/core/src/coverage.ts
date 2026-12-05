import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import type { CoverageMeasures, FileCoverage } from "@qualis/schema";
import { relativeTo, toPosix } from "./paths.js";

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

function mergeLine(target: Map<number, LineCoverage>, line: number, value: LineCoverage): void {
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

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  isArray: (name) =>
    [
      "package",
      "class",
      "line",
      "source",
      "testsuite",
      "testcase",
      "UnitTestResult",
      "Module",
      "File",
      "Class",
      "Method",
      "SequencePoint",
      "BranchPoint",
      "group",
      "sourcefile",
      "file",
    ].includes(name),
});

export function parseXml(content: string): Record<string, unknown> {
  return xml.parse(content) as Record<string, unknown>;
}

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

/**
 * Parses a Go coverage profile (`go test -coverprofile`). Each block `file.go:l1.c1,l2.c2 statements count`
 * marks its lines with its count; a line is covered when any block on it ran. Blocks without statements are
 * skipped. File names are import paths (`example.com/mod/pkg/file.go`), resolved with the project's go.mod files.
 */
export function parseGoCover(content: string): Map<string, Map<number, LineCoverage>> {
  const files = new Map<string, Map<number, LineCoverage>>();
  let sawMode = false;

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();

    if (!line) {
      continue;
    }

    if (line.startsWith("mode:")) {
      sawMode = true;
      continue;
    }

    const m = /^(.+):(\d+)\.\d+,(\d+)\.\d+ (\d+) (\d+)$/.exec(line);

    if (!m) {
      continue;
    }

    const [, file, start, end, statements, count] = m;

    if (Number(statements) === 0) {
      continue;
    }

    const lines = files.get(file!) ?? new Map<number, LineCoverage>();

    files.set(file!, lines);
    const first = Number(start);
    const last = Math.max(first, Number(end));

    for (let n = first; n <= last; n++) {
      mergeLine(lines, n, { hits: Number(count) || 0, conditions: 0, coveredConditions: 0 });
    }
  }

  if (!sawMode) {
    throw new Error("not a Go coverage profile (missing mode: line)");
  }

  return files;
}

/**
 * Maps a Go import path to a project file using the go.mod files found above the analyzed `.go` files.
 * GOPATH-less local packages are written `_/absolute/path/file.go`.
 */
function createGoResolver(baseDir: string, projectFiles: Set<string>) {
  let modules: { path: string; dir: string }[] | null = null;
  const load = () => {
    const found = new Map<string, string>();
    const seen = new Set<string>();

    for (const file of projectFiles) {
      if (!file.endsWith(".go")) {
        continue;
      }

      let dir = path.posix.dirname(file);

      for (;;) {
        if (seen.has(dir)) {
          break;
        }

        seen.add(dir);
        const goMod = path.join(baseDir, dir, "go.mod");

        if (existsSync(goMod)) {
          const m = /^\s*module\s+("?)([^\s"]+)\1/m.exec(readFileSync(goMod, "utf8"));

          if (m) {
            found.set(m[2]!, dir === "." ? "" : dir);
          }

          break;
        }

        if (dir === ".") {
          break;
        }

        dir = path.posix.dirname(dir);
      }
    }

    return [...found].map(([p, dir]) => ({ path: p, dir })).sort((a, b) => b.path.length - a.path.length);
  };

  return (reported: string): string | null => {
    if (reported.startsWith("_/") || /^_[a-zA-Z]:[\\/]/.test(reported)) {
      return null;
    }

    modules ??= load();

    for (const mod of modules) {
      if (!reported.startsWith(`${mod.path}/`)) {
        continue;
      }

      const rest = reported.slice(mod.path.length + 1);
      const file = mod.dir ? `${mod.dir}/${rest}` : rest;

      if (projectFiles.has(file)) {
        return file;
      }
    }

    return null;
  };
}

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
