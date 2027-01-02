import { createHash } from "node:crypto";
import type { FileReport, Issue, NewCodeMeasures, OverallMeasures, QualityGateResult, TextRange } from "@qualis/schema";
import { CoverageSummary } from "../coverage/index.js";
import type { DependencyCheck } from "../dependencies/index.js";
import type { DuplicationResult } from "../duplication/index.js";
import { QualityGate } from "../gate/quality-gate.js";
import { FunctionMeasures } from "../metrics/function-measures.js";
import { IssueRatings } from "../metrics/issue-ratings.js";
import { MeasureMath } from "../metrics/measure-math.js";
import { SourceMask } from "../sensitive/source-mask.js";
import { TestReports, TestSummary } from "../test-reports/index.js";
import type { RunContext } from "./run-context.js";
import type { CoverageInput } from "./inputs-phase.js";
import type { AnalyzedFile } from "./issues-phase.js";
import type { NewCode } from "./setup-phase.js";

type Duplication = DuplicationResult;

type TestResults = Awaited<ReturnType<typeof TestReports.read>>;

type MeasureInputs = {
  analyzed: AnalyzedFile[];
  issues: Issue[];
  duplication: Duplication;
  coverage: CoverageInput;
  tests: TestResults | null;
  failed: Set<string>;
  dependencies: DependencyCheck | null;
};

export class MeasuresPhase {
  /** The measures of the whole project; size, complexity, duplication and coverage count production code only. */
  static overallMeasures(ctx: RunContext, input: MeasureInputs): OverallMeasures {
    const main = input.analyzed.filter((a) => !a.test);
    const testCode = input.analyzed.filter((a) => a.test);
    const { duplication } = input;
    const sum = (pick: (a: AnalyzedFile) => number, of: AnalyzedFile[] = main) => of.reduce((s, a) => s + pick(a), 0);
    const ncloc = sum((a) => a.analysis.measures.ncloc);
    const lines = sum((a) => a.analysis.measures.lines);
    const commentLines = sum((a) => a.analysis.measures.commentLines);
    const complexity = sum((a) => a.analysis.measures.complexity);
    const allFunctions = main.flatMap((a) => a.functions.map((fn) => ({ path: a.file.path, fn })));
    const halstead = main
      .filter((a) => a.analysis.halstead)
      .map((a) => FunctionMeasures.halstead(a.analysis.halstead!));
    let duplicatedLines = 0;

    for (const set of duplication.duplicatedLines.values()) {
      duplicatedLines += set.size;
    }

    const rated = IssueRatings.ratings(input.issues, ncloc, ctx.config.ratings);

    return {
      files: main.length,
      lines,
      ncloc,
      commentLines,
      commentLinesDensity:
        ncloc + commentLines === 0 ? 0 : MeasureMath.round((commentLines / (ncloc + commentLines)) * 100),
      functions: sum((a) => a.analysis.measures.functions),
      classes: sum((a) => a.analysis.measures.classes),
      statements: sum((a) => a.analysis.measures.statements),
      complexity,
      cognitiveComplexity: sum((a) => a.analysis.measures.cognitiveComplexity),
      complexityDensity: ncloc === 0 ? 0 : MeasureMath.round((complexity / ncloc) * 1000),
      functionStats: FunctionMeasures.statistics(allFunctions.map((f) => f.fn)),
      halstead:
        halstead.length === 0
          ? null
          : {
              volume: MeasureMath.round(
                halstead.reduce((s, m) => s + m.volume, 0),
                2,
              ),
              effort: MeasureMath.round(
                halstead.reduce((s, m) => s + m.effort, 0),
                2,
              ),
              deliveredBugs: MeasureMath.round(
                halstead.reduce((s, m) => s + m.deliveredBugs, 0),
                4,
              ),
            },
      hotspots: {
        complexity: FunctionMeasures.hotspots(allFunctions, (f) => f.complexity, "desc"),
        cognitiveComplexity: FunctionMeasures.hotspots(allFunctions, (f) => f.cognitiveComplexity, "desc"),
        maintainabilityIndex: FunctionMeasures.hotspots(allFunctions, (f) => f.maintainabilityIndex, "asc"),
      },
      issues: IssueRatings.count(input.issues),
      ratings: rated.ratings,
      technicalDebtMinutes: rated.technicalDebtMinutes,
      debtRatio: rated.debtRatio,
      duplication: {
        duplicatedLines,
        duplicatedBlocks: duplication.groups.reduce((s, g) => s + g.occurrences.length, 0),
        duplicatedFiles: duplication.duplicatedLines.size,
        duplicatedLinesDensity: lines === 0 ? 0 : MeasureMath.round((duplicatedLines / lines) * 100),
      },
      coverage: CoverageSummary.measures(input.coverage.data),
      tests: input.tests ? TestSummary.measures(input.tests.suites) : null,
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
  static newCodeMeasures(ctx: RunContext, input: MeasureInputs, newCode: NewCode): NewCodeMeasures | null {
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
      ncloc += MeasuresPhase.intersectSize(a.newLines, a.codeLines);
      const dup = input.duplication.duplicatedLines.get(a.file.path);

      if (dup) {
        duplicated += MeasuresPhase.intersectSize(a.newLines, dup);
      }
    }

    const r = IssueRatings.ratings(newIssues, ncloc, ctx.config.ratings);

    return {
      lines,
      ncloc,
      issues: IssueRatings.count(newIssues),
      ratings: r.ratings,
      technicalDebtMinutes: r.technicalDebtMinutes,
      debtRatio: r.debtRatio,
      duplicatedLines: duplicated,
      duplicatedLinesDensity: lines === 0 ? 0 : MeasureMath.round((duplicated / lines) * 100),
      coverage: input.coverage.data.size > 0 ? CoverageSummary.measures(input.coverage.data, newLinesByFile) : null,
    };
  }

  /**
   * Evaluates the quality gate. Conditions without data (or with incomplete data) are named in a warning, with
   * whether they fail the gate: nothing the gate could not check passes silently.
   */
  static qualityGate(
    ctx: RunContext,
    overall: OverallMeasures,
    newCode: NewCodeMeasures | null,
    status: NewCode["status"],
    coverage: CoverageInput,
    missingTests: string | null,
    dependencies: DependencyCheck | null,
  ): QualityGateResult {
    const o = ctx.overrides;
    const result = QualityGate.evaluate(ctx.config.qualityGate, overall, newCode, {
      ...(o.onNoData && { onNoData: o.onNoData }),
      ...(o.onNoDataDefault && { onNoDataDefault: o.onNoDataDefault }),
      newCode: status,
      coverage: coverage.missing,
      tests: missingTests,
      dependencies:
        dependencies && dependencies.unchecked > 0
          ? `${dependencies.unchecked} of ${dependencies.report.packages} dependency version(s) were not checked for vulnerabilities (${dependencies.uncheckedReason}); the result covers the code and the checked packages only`
          : null,
    });
    const unchecked = result.conditions.filter((c) => c.reason !== undefined && c.onNoData !== "ignore");

    const list = (conditions: typeof unchecked) =>
      conditions.map((c) => `${c.metric} (${c.scope === "new" ? "new code" : "overall"}): ${c.reason}`).join("; ");
    const failing = unchecked.filter((c) => c.onNoData === "fail");
    const warned = unchecked.filter((c) => c.onNoData === "warn");

    if (failing.length > 0) {
      ctx.diag(
        "warning",
        "quality-gate",
        `${failing.length} condition(s) without data fail the gate: ${list(failing)}`,
      );
    }

    if (warned.length > 0) {
      ctx.diag(
        "warning",
        "quality-gate",
        `${warned.length} condition(s) were not evaluated for lack of data and do not fail the gate: ${list(warned)}. Set qualityGate.onNoData to "fail" (or run with --strict) to fail it`,
      );
    }

    return result;
  }

  /** The per-file part of the report. */
  static fileReports(
    ctx: RunContext,
    analyzed: AnalyzedFile[],
    duplication: Duplication,
    coverage: CoverageInput,
    secrets: ReadonlyMap<string, TextRange[]> = new Map(),
  ): FileReport[] {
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
          technicalDebtMinutes: a.issues
            .filter((i) => i.type === "code-smell")
            .reduce((s, i) => s + i.effortMinutes, 0),
          halstead: a.analysis.halstead ? FunctionMeasures.halstead(a.analysis.halstead) : null,
          maintainabilityIndex: fileMis.length === 0 ? null : Math.min(...fileMis),
        },
        functions: a.functions,
        sha256: createHash("sha256").update(a.content, "utf8").digest("hex"),
      };

      if (a.newLines) {
        report.newLines = [...a.newLines].sort((x, y) => x - y);
      }

      if (lineCoverage) {
        report.coverage = {
          ...(coverage.notInReports.has(a.file.path) && { notInReports: true }),
          ...CoverageSummary.ofFile(lineCoverage),
        };
      }

      if (ctx.config.output.includeSources) {
        report.source = SourceMask.hide(a.content, secrets.get(a.file.path) ?? []);
      }

      return report;
    });
  }

  /** The number of values both sets hold. */
  private static intersectSize(a: Set<number>, b: Set<number>): number {
    let n = 0;

    for (const x of a) {
      if (b.has(x)) {
        n++;
      }
    }

    return n;
  }
}
