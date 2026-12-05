// Quality gate: metrics, conditions and results.
import type { Rating } from "./common.js";

export type MetricScope = "overall" | "new";

export type GateOperator = "gt" | "lt";

export interface QualityGateConditionResult {
  metric: GateMetric;
  scope: MetricScope;
  operator: GateOperator;
  threshold: number | Rating;
  actual: number | Rating | null;
  status: "passed" | "failed" | "no-data";
  /**
   * Set when the condition had no data: the policy that applied (`fail` turns the status into `failed`).
   * Conditions that do not apply to the analysis (new code on the reference branch, or disabled) get `ignore`.
   */
  onNoData?: NoDataPolicy;
  /** Set when the condition had no data: why, in words. */
  reason?: string;
}

/** What a quality gate condition without data does. */
export type NoDataPolicy = "ignore" | "warn" | "fail";

export interface QualityGateResult {
  name: string;
  status: "passed" | "failed";
  conditions: QualityGateConditionResult[];
}

export const GATE_METRICS = [
  "reliabilityRating",
  "securityRating",
  "maintainabilityRating",
  "issues",
  "blockerIssues",
  "criticalIssues",
  "majorIssues",
  "bugs",
  "vulnerabilities",
  "securityHotspots",
  "codeSmells",
  "technicalDebtMinutes",
  "debtRatio",
  "coverage",
  "lineCoverage",
  "branchCoverage",
  "duplicatedLinesDensity",
  "testFailures",
  "testSuccessDensity",
  "failedFiles",
  "uncheckedDependencies",
] as const;

export type GateMetric = (typeof GATE_METRICS)[number];

/** Metrics that also exist on new code. */
export const NEW_CODE_GATE_METRICS: readonly GateMetric[] = [
  "reliabilityRating",
  "securityRating",
  "maintainabilityRating",
  "issues",
  "blockerIssues",
  "criticalIssues",
  "majorIssues",
  "bugs",
  "vulnerabilities",
  "securityHotspots",
  "codeSmells",
  "technicalDebtMinutes",
  "debtRatio",
  "coverage",
  "lineCoverage",
  "branchCoverage",
  "duplicatedLinesDensity",
];

export interface GateCondition {
  metric: GateMetric;
  /** Defaults to `overall`. */
  scope?: MetricScope;
  /** `gt`: fails when the value is greater (worse rating) than the threshold. `lt`: fails when lower. */
  operator: GateOperator;
  threshold: number | Rating;
  /** What the condition does without data (default: `qualityGate.onNoData`, itself `warn` by default). */
  onNoData?: NoDataPolicy;
}
