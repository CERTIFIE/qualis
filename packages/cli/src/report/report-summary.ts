import type { Report } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";
import { ComplexitySection } from "./complexity-section.js";
import { DependenciesSection } from "./dependencies-section.js";
import { DiagnosticsSection } from "./diagnostics-section.js";
import { EnvironmentSection } from "./environment-section.js";
import { ProjectTagsText } from "./project-tags-text.js";
import { GateSection } from "./gate-section.js";
import { MeasuresSection } from "./measures-section.js";
import { TestsSection } from "./tests-section.js";

/** The summary of a report for a person at the terminal. */
export class ReportSummary {
  /** The summary, ending with the report files that were written. */
  static text(report: Report, written: readonly string[]): string {
    const { overall, newCode } = report.measures;

    return [
      "",
      ReportSummary.title(report),
      ...ProjectTagsText.lines(report.project.tags),
      "",
      ...GateSection.lines(report.qualityGate),
      "",
      ...MeasuresSection.overall(overall),
      ...DependenciesSection.lines(report.dependencies),
      ...TestsSection.lines(overall.tests, report.analysis.missingData),
      ...ComplexitySection.lines(overall),
      ...MeasuresSection.newCode(newCode, report.analysis),
      ...DiagnosticsSection.lines(report.diagnostics),
      ...EnvironmentSection.lines(report.environment),
      ...(written.length > 0 ? ["", ...written.map((file) => Style.dim(`Report: ${file}`))] : []),
      "",
    ].join("\n");
  }

  private static title(report: Report): string {
    const { files, ncloc, testCode } = report.measures.overall;
    const tests = testCode && testCode.files > 0 ? ` (+ ${testCode.files} test files, ${testCode.ncloc} lines)` : "";
    const size = `${files} files, ${ncloc} lines of code${tests}, ${report.analysis.durationMs} ms`;

    return `${Style.bold(SafeText.line(report.project.name))}  ${Style.dim(size)}`;
  }
}
