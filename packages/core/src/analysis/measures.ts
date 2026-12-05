import { createHash } from "node:crypto";
import type { FileReport, Issue, NewCodeMeasures, OverallMeasures, QualityGateResult } from "@qualis/schema";
import { coverageMeasures, fileCoverage } from "../coverage.js";
import type { DependencyCheck } from "../dependencies/index.js";
import type { detectDuplications } from "../duplication.js";
import { evaluateGate } from "../gate.js";
import { countIssues, functionStatistics, halsteadMeasures, hotspots, ratings, round } from "../metrics.js";
import { testMeasures } from "../tests.js";
import { intersectSize, type RunContext } from "./context.js";
import type { CoverageInput } from "./inputs.js";
import type { AnalyzedFile } from "./issues.js";
import type { NewCode } from "./setup.js";

type Duplication = ReturnType<typeof detectDuplications>;
type TestResults = Awaited<ReturnType<typeof import("../tests.js").importTests>>;

export interface MeasureInputs {
  analyzed: AnalyzedFile[];
  issues: Issue[];
  duplication: Duplication;
  coverage: CoverageInput;
  tests: TestResults | null;
  failed: Set<string>;
  dependencies: DependencyCheck | null;
}

/** The measures of the whole project; size, complexity, duplication and coverage count production code only. */
export function overallMeasures(ctx: RunContext, input: MeasureInputs): OverallMeasures {
  const main = input.analyzed.filter((a) => !a.test);
  const testCode = input.analyzed.filter((a) => a.test);
  const { duplication } = input;
  const sum = (pick: (a: AnalyzedFile) => number, of: AnalyzedFile[] = main) => of.reduce((s, a) => s + pick(a), 0);
  const ncloc = sum((a) => a.analysis.measures.ncloc);
  const lines = sum((a) => a.analysis.measures.lines);
  const commentLines = sum((a) => a.analysis.measures.commentLines);
  const complexity = sum((a) => a.analysis.measures.complexity);
  const allFunctions = main.flatMap((a) => a.functions.map((fn) => ({ path: a.file.path, fn })));
  const halstead = main.filter((a) => a.analysis.halstead).map((a) => halsteadMeasures(a.analysis.halstead!));
  let duplicatedLines = 0;

  for (const set of duplication.duplicatedLines.values()) {
    duplicatedLines += set.size;
  }

  const rated = ratings(input.issues, ncloc, ctx.config.ratings);

  return {
    files: main.length,
    lines,
    ncloc,
    commentLines,
    commentLinesDensity: ncloc + commentLines === 0 ? 0 : round((commentLines / (ncloc + commentLines)) * 100),
    functions: sum((a) => a.analysis.measures.functions),
    classes: sum((a) => a.analysis.measures.classes),
    statements: sum((a) => a.analysis.measures.statements),
    complexity,
    cognitiveComplexity: sum((a) => a.analysis.measures.cognitiveComplexity),
    complexityDensity: ncloc === 0 ? 0 : round((complexity / ncloc) * 1000),
    functionStats: functionStatistics(allFunctions.map((f) => f.fn)),
    halstead:
      halstead.length === 0
        ? null
        : {
          volume: round(halstead.reduce((s, m) => s + m.volume, 0), 2),
          effort: round(halstead.reduce((s, m) => s + m.effort, 0), 2),
          deliveredBugs: round(halstead.reduce((s, m) => s + m.deliveredBugs, 0), 4),
        },
    hotspots: {
      complexity: hotspots(allFunctions, (f) => f.complexity, "desc"),
      cognitiveComplexity: hotspots(allFunctions, (f) => f.cognitiveComplexity, "desc"),
      maintainabilityIndex: hotspots(allFunctions, (f) => f.maintainabilityIndex, "asc"),
    },
    issues: countIssues(input.issues),
    ratings: rated.ratings,
    technicalDebtMinutes: rated.technicalDebtMinutes,
    debtRatio: rated.debtRatio,
    duplication: {
      duplicatedLines,
      duplicatedBlocks: duplication.groups.reduce((s, g) => s + g.occurrences.length, 0),
      duplicatedFiles: duplication.duplicatedLines.size,
      duplicatedLinesDensity: lines === 0 ? 0 : round((duplicatedLines / lines) * 100),
    },
    coverage: coverageMeasures(input.coverage.data),
    tests: input.tests ? testMeasures(input.tests.suites) : null,
    testCode: {
      files: testCode.length,
      lines: sum((a) => a.analysis.measures.lines, testCode),
      ncloc: sum((a) => a.analysis.measures.ncloc, testCode),
    },
    failedFiles: input.failed.size,
    uncheckedDependencies: input.dependencies ? input.dependencies.unchecked : null,
  };
}

/** The measures of the lines changed since the new code reference; null when new code is unknown. */
export function newCodeMeasures(ctx: RunContext, input: MeasureInputs, newCode: NewCode): NewCodeMeasures | null {
  if (!newCode.changed) {
    return null;
  }

  const newLinesByFile = new Map<string, Set<number>>();

  for (const a of input.analyzed) {
    if (a.newLines && a.newLines.size > 0) {
      newLinesByFile.set(a.file.path, a.newLines);
    }
  }

  const newIssues = input.issues.filter((i) => i.isNew);
  let lines = 0;
  let ncloc = 0;
  let duplicated = 0;

  for (const a of input.analyzed) {
    if (a.test || !a.newLines) {
      continue;
    }

    lines += a.newLines.size;
    ncloc += intersectSize(a.newLines, a.codeLines);
    const dup = input.duplication.duplicatedLines.get(a.file.path);

    if (dup) {
      duplicated += intersectSize(a.newLines, dup);
    }
  }

  const r = ratings(newIssues, ncloc, ctx.config.ratings);

  return {
    lines,
    ncloc,
    issues: countIssues(newIssues),
    ratings: r.ratings,
    technicalDebtMinutes: r.technicalDebtMinutes,
    debtRatio: r.debtRatio,
    duplicatedLines: duplicated,
    duplicatedLinesDensity: lines === 0 ? 0 : round((duplicated / lines) * 100),
    coverage: input.coverage.data.size > 0 ? coverageMeasures(input.coverage.data, newLinesByFile) : null,
  };
}

/**
 * Evaluates the quality gate. Conditions without data (or with incomplete data) are named in a warning, with
 * whether they fail the gate: nothing the gate could not check passes silently.
 */
export function qualityGate(
  ctx: RunContext,
  overall: OverallMeasures,
  newCode: NewCodeMeasures | null,
  status: NewCode["status"],
  coverage: CoverageInput,
  missingTests: string | null,
  dependencies: DependencyCheck | null,
): QualityGateResult {
  const o = ctx.overrides;
  const result = evaluateGate(ctx.config.qualityGate, overall, newCode, {
    onNoData: o.onNoData ?? ctx.config.qualityGate.onNoData ?? o.onNoDataDefault ?? "warn",
    newCode: status,
    coverage: coverage.missing,
    tests: missingTests,
    dependencies:
      dependencies && dependencies.unchecked > 0
        ? `${dependencies.unchecked} of ${dependencies.report.packages} dependency version(s) were not checked for vulnerabilities (${dependencies.uncheckedReason}); the result covers the code and the checked packages only`
        : null,
  });
  const unchecked = result.conditions.filter((c) => c.reason !== undefined && c.onNoData !== "ignore");

  if (unchecked.length > 0) {
    const list = unchecked.map((c) => `${c.metric} (${c.scope === "new" ? "new code" : "overall"}): ${c.reason}`).join("; ");
    const failing = unchecked.filter((c) => c.onNoData === "fail").length;

    ctx.diag(
      "warning",
      "quality-gate",
      failing > 0
        ? `${failing} condition(s) without data fail the gate: ${list}`
        : `${unchecked.length} condition(s) were not evaluated for lack of data and do not fail the gate: ${list}. Set qualityGate.onNoData to "fail" (or run with --strict) to fail it`,
    );
  }

  return result;
}

/** The per-file part of the report. */
export function fileReports(ctx: RunContext, analyzed: AnalyzedFile[], duplication: Duplication, coverage: CoverageInput): FileReport[] {
  return analyzed.map((a) => {
    const m = a.analysis.measures;
    const lineCoverage = coverage.data.get(a.file.path);
    const fileMis = a.functions.map((f) => f.maintainabilityIndex).filter((x): x is number => x !== null);
    const report: FileReport = {
      path: a.file.path,
      language: a.file.language,
      plugin: a.plugin,
      ...(a.test && { test: true }),
      measures: {
        lines: m.lines,
        ncloc: m.ncloc,
        commentLines: m.commentLines,
        functions: m.functions,
        classes: m.classes,
        statements: m.statements,
        complexity: m.complexity,
        cognitiveComplexity: m.cognitiveComplexity,
        issues: a.issues.length,
        duplicatedLines: duplication.duplicatedLines.get(a.file.path)?.size ?? 0,
        technicalDebtMinutes: a.issues.filter((i) => i.type === "code-smell").reduce((s, i) => s + i.effortMinutes, 0),
        halstead: a.analysis.halstead ? halsteadMeasures(a.analysis.halstead) : null,
        maintainabilityIndex: fileMis.length === 0 ? null : Math.min(...fileMis),
      },
      functions: a.functions,
      sha256: createHash("sha256").update(a.content, "utf8").digest("hex"),
    };

    if (a.newLines) {
      report.newLines = [...a.newLines].sort((x, y) => x - y);
    }

    if (lineCoverage) {
      report.coverage = { ...(coverage.notInReports.has(a.file.path) && { notInReports: true }), ...fileCoverage(lineCoverage) };
    }

    if (ctx.config.output.includeSources) {
      report.source = a.content;
    }

    return report;
  });
}
