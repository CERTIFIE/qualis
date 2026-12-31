import type { GateMetric, NewCodeMeasures, OverallMeasures, Rating } from "@qualis/schema";

/** The value of a metric: a number, a rating, or null without data. */
export type MetricValue = number | Rating | null;

/** Measures available both overall and on new code. */
type CommonMeasures = Pick<OverallMeasures, "issues" | "ratings" | "technicalDebtMinutes" | "debtRatio" | "coverage">;

/** The values of the gate metrics in the measures of the report. */
export class GateValues {
  static overall(metric: GateMetric, m: OverallMeasures): MetricValue {
    const common = GateValues.common(metric, m);

    if (common !== undefined) {
      return common;
    }

    switch (metric) {
      case "duplicatedLinesDensity":
        return m.duplication.duplicatedLinesDensity;
      case "testFailures":
        return m.tests ? m.tests.failed + m.tests.errors : null;
      case "testSuccessDensity":
        return m.tests?.successDensity ?? null;
      case "failedFiles":
        return m.failedFiles ?? 0;
      case "uncheckedDependencies":
        return m.uncheckedDependencies ?? null;
      default:
        return null;
    }
  }

  static newCode(metric: GateMetric, m: NewCodeMeasures): MetricValue {
    const common = GateValues.common(metric, m);

    if (common !== undefined) {
      return common;
    }

    if (metric === "duplicatedLinesDensity") {
      return m.ncloc === 0 ? null : m.duplicatedLinesDensity;
    }

    return null;
  }

  /** The value of a metric both scopes have; undefined for the others. */
  private static common(metric: GateMetric, m: CommonMeasures): MetricValue | undefined {
    switch (metric) {
      case "reliabilityRating":
        return m.ratings.reliability;
      case "securityRating":
        return m.ratings.security;
      case "maintainabilityRating":
        return m.ratings.maintainability;
      case "issues":
        return m.issues.total;
      case "blockerIssues":
        return m.issues.blocker;
      case "criticalIssues":
        return m.issues.critical;
      case "majorIssues":
        return m.issues.major;
      case "bugs":
        return m.issues.bugs;
      case "vulnerabilities":
        return m.issues.vulnerabilities;
      case "securityHotspots":
        return m.issues.securityHotspots;
      case "codeSmells":
        return m.issues.codeSmells;
      case "technicalDebtMinutes":
        return m.technicalDebtMinutes;
      case "debtRatio":
        return m.debtRatio;
      case "coverage":
        return m.coverage?.coverage ?? null;
      case "lineCoverage":
        return m.coverage?.lineCoverage ?? null;
      case "branchCoverage":
        return m.coverage?.branchCoverage ?? null;
      default:
        return undefined;
    }
  }
}
