import { createHash } from "node:crypto";
import type {
  ActiveRule,
  CoverageMeasures,
  FileReport,
  FunctionReport,
  Issue,
  IssueCounts,
  IssueType,
  Report,
  Severity,
} from "@qualis/schema";

// Reports built from fixed values, for the tests of the screens and for the pictures they are compared with.

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

const TYPE_COUNT = {
  bug: "bugs",
  vulnerability: "vulnerabilities",
  "security-hotspot": "securityHotspots",
  "code-smell": "codeSmells",
} as const;

const CHARACTERISTIC = {
  bug: "reliability",
  vulnerability: "security",
  "security-hotspot": "security",
  "code-smell": "maintainability",
} as const;

export function rule(id: string, type: IssueType, severity: Severity, more: Partial<ActiveRule> = {}): ActiveRule {
  const plugin = id.slice(0, id.indexOf(":"));

  return {
    id,
    name: `Rule ${id.slice(plugin.length + 1).replaceAll("-", " ")}`,
    languages: ["typescript"],
    type,
    severity,
    tags: [plugin],
    enabledByDefault: true,
    effortMinutes: 10,
    description: `Finds the pattern of \`${id}\`.`,
    rationale: "The pattern makes the code harder to change.\n\nIt also hides mistakes.",
    references: [{ publisher: "Example", title: `About ${id}`, url: "https://example.com/rule" }],
    plugin,
    defaultSeverity: severity,
    paramValues: {},
    ...more,
  };
}

/** An issue of a rule on a line of a file; its id comes from what it is about, as the analyzer's. */
export function issue(of: ActiveRule, path: string, line: number, more: Partial<Issue> = {}): Issue {
  return {
    id: sha256(`${of.id}:${path}:${line}`).slice(0, 20),
    ruleId: of.id,
    type: of.type,
    characteristic: CHARACTERISTIC[of.type],
    severity: of.severity,
    message: `Remove \`value${line}\`: ${of.name.toLowerCase()}.`,
    path,
    range: { startLine: line, startColumn: 3, endLine: line, endColumn: 12 },
    effortMinutes: of.effortMinutes,
    tags: of.tags,
    isNew: false,
    ...more,
  };
}

export function fn(name: string, line: number, complexity: number, maintainability: number | null): FunctionReport {
  return {
    name,
    kind: "function",
    range: { startLine: line, startColumn: 1, endLine: line + 4, endColumn: 2 },
    ncloc: 5,
    parameters: 1,
    complexity,
    cognitiveComplexity: complexity * 2,
    maxNestingDepth: 1,
    halstead: null,
    maintainabilityIndex: maintainability,
  };
}

type FileParts = Partial<Omit<FileReport, "measures">> & { measures?: Partial<FileReport["measures"]> };

/** A file with as many lines as its source; the measures of a report are computed from its files and issues. */
export function file(path: string, lines: number, more: FileParts = {}): FileReport {
  const functions = more.functions ?? [];
  const indexes = functions.map((f) => f.maintainabilityIndex).filter((n) => n !== null);

  return {
    path,
    language: "typescript",
    plugin: "typescript",
    ...more,
    functions,
    measures: {
      lines,
      ncloc: Math.ceil(lines * 0.8),
      commentLines: Math.floor(lines / 10),
      functions: functions.length,
      classes: 0,
      statements: lines,
      complexity: functions.reduce((sum, f) => sum + f.complexity, 0),
      cognitiveComplexity: functions.reduce((sum, f) => sum + f.cognitiveComplexity, 0),
      issues: 0,
      duplicatedLines: 0,
      technicalDebtMinutes: 0,
      halstead: null,
      maintainabilityIndex: indexes.length > 0 ? Math.min(...indexes) : null,
      ...more.measures,
    },
  };
}

export function counts(issues: Issue[]): IssueCounts {
  const result: IssueCounts = {
    total: issues.length,
    blocker: 0,
    critical: 0,
    major: 0,
    minor: 0,
    info: 0,
    bugs: 0,
    vulnerabilities: 0,
    securityHotspots: 0,
    codeSmells: 0,
  };

  for (const { type, severity } of issues) {
    result[severity]++;
    result[TYPE_COUNT[type]]++;
  }

  return result;
}

export function coverage(covered: number, lines: number, conditions = 0, coveredConditions = 0): CoverageMeasures {
  return {
    linesToCover: lines,
    coveredLines: covered,
    uncoveredLines: lines - covered,
    conditionsToCover: conditions,
    coveredConditions,
    uncoveredConditions: conditions - coveredConditions,
    lineCoverage: (covered / lines) * 100,
    branchCoverage: conditions > 0 ? (coveredConditions / conditions) * 100 : null,
    coverage: ((covered + coveredConditions) / (lines + conditions)) * 100,
  };
}

const sumOf = (
  files: FileReport[],
  key: "lines" | "ncloc" | "commentLines" | "functions" | "statements" | "complexity" | "cognitiveComplexity",
) => files.reduce((sum, f) => sum + f.measures[key], 0);

/** The functions with the highest (or lowest) value, as the report ranks them. */
function ranked(files: FileReport[], value: (f: FunctionReport) => number | null, lowest = false) {
  return files
    .flatMap((f) =>
      f.functions.flatMap((g) => {
        const v = value(g);

        return v === null ? [] : [{ path: f.path, name: g.name, startLine: g.range.startLine, value: v }];
      }),
    )
    .sort((a, b) => (lowest ? a.value - b.value : b.value - a.value))
    .slice(0, 10);
}

export interface ReportParts {
  key: string;
  name: string;
  finishedAt: string;
  files: FileReport[];
  issues?: Issue[];
  rules?: ActiveRule[];
  gate?: Report["qualityGate"];
  overall?: Partial<Report["measures"]["overall"]>;
  analysis?: Partial<Report["analysis"]>;
  more?: Partial<Report>;
  project?: Partial<Report["project"]>;
}

/** A valid report: the parts given, and the measures that follow from the files and the issues. */
export function report({
  key,
  name,
  finishedAt,
  files,
  issues = [],
  rules = [],
  gate,
  overall,
  analysis,
  more,
  project,
}: ReportParts): Report {
  const functions = files.flatMap((f) => f.functions);
  const complexities = functions.map((f) => f.complexity);
  const indexes = functions.map((f) => f.maintainabilityIndex).filter((n) => n !== null);
  const between = (values: number[], low: number, high: number) => values.filter((v) => v >= low && v <= high).length;
  const ncloc = sumOf(files, "ncloc");
  const debt = issues.filter((i) => i.type === "code-smell").reduce((sum, i) => sum + i.effortMinutes, 0);
  const duplicatedLines = files.reduce((sum, f) => sum + f.measures.duplicatedLines, 0);
  const lines = sumOf(files, "lines");

  return {
    schemaVersion: "1.0.0",
    tool: {
      name: "qualis",
      version: "1.2.0",
      plugins: [
        {
          id: "typescript",
          name: "TypeScript / JavaScript",
          version: "1.2.0",
          apiVersion: 1,
          transport: "module",
          kind: "language",
          languages: ["typescript", "javascript"],
        },
        {
          id: "roslyn",
          name: "Roslyn (.NET code analysis)",
          version: "1.2.0",
          apiVersion: 1,
          transport: "process",
          kind: "rule-pack",
          languages: ["csharp"],
        },
      ],
    },
    project: { key, name, ...project },
    analysis: {
      id: `${key}-${finishedAt}`,
      startedAt: finishedAt,
      finishedAt,
      durationMs: 4200,
      vcs: null,
      newCode: null,
      ...analysis,
    },
    qualityGate: gate ?? { name: "Qualis default", status: "passed", conditions: [] },
    measures: {
      overall: {
        files: files.length,
        lines,
        ncloc,
        commentLines: sumOf(files, "commentLines"),
        commentLinesDensity: 9.5,
        functions: functions.length,
        classes: 3,
        statements: sumOf(files, "statements"),
        complexity: sumOf(files, "complexity"),
        cognitiveComplexity: sumOf(files, "cognitiveComplexity"),
        complexityDensity: 120,
        functionStats: {
          count: functions.length,
          averageComplexity: 4.2,
          maxComplexity: Math.max(0, ...complexities),
          averageCognitiveComplexity: 6.1,
          maxCognitiveComplexity: Math.max(0, ...functions.map((f) => f.cognitiveComplexity)),
          averageNcloc: 5,
          averageParameters: 1,
          maxNestingDepth: 1,
          complexityDistribution: {
            low: between(complexities, 0, 10),
            moderate: between(complexities, 11, 20),
            high: between(complexities, 21, 50),
            veryHigh: between(complexities, 51, Infinity),
          },
          averageMaintainabilityIndex: indexes.length > 0 ? 48.5 : null,
          minMaintainabilityIndex: indexes.length > 0 ? Math.min(...indexes) : null,
          maintainabilityDistribution:
            indexes.length > 0
              ? { high: between(indexes, 20, 100), moderate: between(indexes, 10, 19), low: between(indexes, 0, 9) }
              : null,
        },
        halstead: null,
        hotspots: {
          complexity: ranked(files, (f) => f.complexity),
          cognitiveComplexity: ranked(files, (f) => f.cognitiveComplexity),
          maintainabilityIndex: ranked(files, (f) => f.maintainabilityIndex, true),
        },
        issues: counts(issues),
        ratings: { reliability: "A", security: "A", maintainability: "A" },
        technicalDebtMinutes: debt,
        debtRatio: 1.25,
        duplication: {
          duplicatedLines,
          duplicatedBlocks: duplicatedLines > 0 ? 2 : 0,
          duplicatedFiles: files.filter((f) => f.measures.duplicatedLines > 0).length,
          duplicatedLinesDensity: (duplicatedLines / lines) * 100,
        },
        coverage: null,
        tests: null,
        ...overall,
      },
      newCode: null,
    },
    files,
    issues,
    rules,
    duplications: [],
    tests: null,
    coverageReports: [],
    diagnostics: [],
    ...more,
  };
}
