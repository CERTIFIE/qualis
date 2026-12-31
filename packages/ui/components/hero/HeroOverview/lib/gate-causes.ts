import type { GateMetric, Issue, IssueType, QualityGateConditionResult, Report, Severity } from "@qualis/schema";
import type { GateCause } from "@/components/hero/HeroOverview/types/gate-cause";
import { IssueOrder } from "@/lib/issue-order";

/** Finds what to fix for a condition of the quality gate to pass. */
export class GateCauses {
  private static readonly TYPE: Partial<Record<GateMetric, IssueType>> = {
    reliabilityRating: "bug",
    bugs: "bug",
    securityRating: "vulnerability",
    vulnerabilities: "vulnerability",
    securityHotspots: "security-hotspot",
    maintainabilityRating: "code-smell",
    codeSmells: "code-smell",
    technicalDebtMinutes: "code-smell",
    debtRatio: "code-smell",
  };
  private static readonly SEVERITY: Partial<Record<GateMetric, Severity>> = {
    blockerIssues: "blocker",
    criticalIssues: "critical",
    majorIssues: "major",
  };
  private static readonly COVERAGE: readonly GateMetric[] = ["coverage", "lineCoverage", "branchCoverage"];

  /** The worst issues first, and the files with most lines not run first; empty when the report cannot say. */
  static of(report: Report, { metric, scope }: QualityGateConditionResult): GateCause {
    const isNew = scope === "new";

    return {
      issues: IssueOrder.sort(
        report.issues.filter((issue) => (issue.isNew || !isNew) && GateCauses.counts(metric, issue)),
        "severity",
      ),
      files: GateCauses.COVERAGE.includes(metric) ? GateCauses.uncovered(report, isNew) : [],
    };
  }

  private static counts(metric: GateMetric, { type, severity }: Issue): boolean {
    return metric === "issues" || GateCauses.TYPE[metric] === type || GateCauses.SEVERITY[metric] === severity;
  }

  private static uncovered({ files }: Report, isNew: boolean): GateCause["files"] {
    return files
      .map(({ path, coverage, newLines }) => {
        const partial = coverage?.partialLines.map(({ line }) => line) ?? [];
        const lines = [...new Set([...(coverage?.uncoveredLines ?? []), ...partial])].sort((a, b) => a - b);

        return { path, lines: isNew ? lines.filter((line) => newLines?.includes(line)) : lines };
      })
      .filter(({ lines }) => lines.length > 0)
      .sort((a, b) => b.lines.length - a.lines.length || a.path.localeCompare(b.path));
  }
}
