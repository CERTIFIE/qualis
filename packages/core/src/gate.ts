import {
  NEW_CODE_GATE_METRICS,
  RATINGS,
  type GateCondition,
  type GateMetric,
  type NewCodeMeasures,
  type NoDataPolicy,
  type OverallMeasures,
  type QualityGateConditionResult,
  type QualityGateResult,
  type Rating,
} from "@qualis/schema";

type MetricValue = number | Rating | null;

/** Measures available both overall and on new code. */
type CommonMeasures = Pick<OverallMeasures, "issues" | "ratings" | "technicalDebtMinutes" | "debtRatio" | "coverage">;

function commonValue(metric: GateMetric, m: CommonMeasures): MetricValue | undefined {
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

function overallValue(metric: GateMetric, m: OverallMeasures): MetricValue {
  const common = commonValue(metric, m);

  if (common !== undefined) {
    return common;
  }

  if (metric === "duplicatedLinesDensity") {
    return m.duplication.duplicatedLinesDensity;
  }

  if (metric === "testFailures") {
    return m.tests ? m.tests.failed + m.tests.errors : null;
  }

  if (metric === "testSuccessDensity") {
    return m.tests?.successDensity ?? null;
  }

  if (metric === "failedFiles") {
    return m.failedFiles ?? 0;
  }

  if (metric === "uncheckedDependencies") {
    return m.uncheckedDependencies ?? null;
  }

  return null;
}

function newCodeValue(metric: GateMetric, m: NewCodeMeasures): MetricValue {
  const common = commonValue(metric, m);

  if (common !== undefined) {
    return common;
  }

  if (metric === "duplicatedLinesDensity") {
    return m.ncloc === 0 ? null : m.duplicatedLinesDensity;
  }

  return null;
}

const isRatingMetric = (metric: GateMetric) => metric.endsWith("Rating");

function toNumber(value: number | Rating): number {
  return typeof value === "number" ? value : RATINGS.indexOf(value) + 1;
}

export class GateConfigError extends Error {}

/** Checks that conditions are consistent (scope supported, rating thresholds on rating metrics). */
export function checkConditions(conditions: GateCondition[]): void {
  for (const c of conditions) {
    if ((c.scope ?? "overall") === "new" && !NEW_CODE_GATE_METRICS.includes(c.metric)) {
      throw new GateConfigError(`Quality gate metric "${c.metric}" is not available on new code`);
    }

    if (isRatingMetric(c.metric) !== (typeof c.threshold === "string")) {
      throw new GateConfigError(
        isRatingMetric(c.metric)
          ? `Quality gate metric "${c.metric}" needs a rating threshold (A-E)`
          : `Quality gate metric "${c.metric}" needs a numeric threshold`,
      );
    }
  }
}

/** Why data is missing, to explain and classify the conditions without data. */
export interface GateContext {
  /** Policy for the conditions without data that overrides `qualityGate.onNoData` (e.g. `--strict`). */
  onNoData?: NoDataPolicy;
  /** Why there is no new code, when there is none. */
  newCode?: { status: "disabled" | "reference-branch" | "unavailable"; message: string } | null;
  /** Why there is no coverage, when there is none. */
  coverage?: string | null;
  /** Why there are no test results, when there are none. */
  tests?: string | null;
  /**
   * Why the vulnerabilities of the dependencies are not all known (sources unreachable, offline without cache),
   * when they are not. A security condition that passes then says so: it passes on what could be checked only.
   */
  dependencies?: string | null;
}

/** Conditions whose value counts the vulnerabilities of the dependencies too. */
const DEPENDENCY_SECURITY_METRICS = new Set<GateMetric>(["securityRating", "vulnerabilities"]);

const COVERAGE_METRICS = new Set<GateMetric>(["coverage", "lineCoverage", "branchCoverage"]);

/** Why a condition has no data, and whether it applies at all (a condition that does not apply is never failed). */
function noDataReason(
  c: GateCondition,
  scope: "overall" | "new",
  overall: OverallMeasures,
  newCode: NewCodeMeasures | null,
  context: GateContext,
): { reason: string; applicable: boolean } {
  if (scope === "new" && !newCode) {
    const status = context.newCode;

    if (!status) {
      return { reason: "no new code", applicable: true };
    }

    return { reason: status.message, applicable: status.status === "unavailable" };
  }

  if (COVERAGE_METRICS.has(c.metric)) {
    if (!overall.coverage) {
      return { reason: context.coverage ?? "no coverage report", applicable: true };
    }

    return { reason: "no new lines to cover", applicable: false };
  }

  if (c.metric === "uncheckedDependencies") {
    return { reason: "the dependency check is disabled", applicable: false };
  }

  if (c.metric === "testFailures" || c.metric === "testSuccessDensity") {
    if (!overall.tests) {
      return { reason: context.tests ?? "no test report", applicable: true };
    }

    return { reason: "no test was executed", applicable: true };
  }

  if (scope === "new" && newCode && newCode.ncloc === 0) {
    return { reason: "no new lines of code", applicable: false };
  }

  return { reason: "no data", applicable: true };
}

/**
 * Evaluates the quality gate. A condition without data (e.g. coverage without
 * reports, or new code that cannot be determined) is reported as `no-data`, with
 * the reason, and handled by its `onNoData` policy: `ignore` and `warn` (default)
 * do not fail the gate, `fail` does. A condition that does not apply (new code on
 * the reference branch itself, or new code disabled) is never failed.
 */
export function evaluateGate(
  gate: { name: string; conditions: GateCondition[]; onNoData?: NoDataPolicy },
  overall: OverallMeasures,
  newCode: NewCodeMeasures | null,
  context: GateContext = {},
): QualityGateResult {
  const defaultPolicy = context.onNoData ?? gate.onNoData ?? "warn";
  const conditions: QualityGateConditionResult[] = gate.conditions.map((c) => {
    const scope = c.scope ?? "overall";
    const actual = scope === "overall" ? overallValue(c.metric, overall) : newCode ? newCodeValue(c.metric, newCode) : null;
    const base = { metric: c.metric, scope, operator: c.operator, threshold: c.threshold, actual };

    if (actual === null) {
      const { reason, applicable } = noDataReason(c, scope, overall, newCode, context);
      const onNoData: NoDataPolicy = applicable ? (c.onNoData ?? defaultPolicy) : "ignore";

      return { ...base, status: onNoData === "fail" ? "failed" : "no-data", onNoData, reason };
    }

    const a = toNumber(actual);
    const t = toNumber(c.threshold);
    const failed = c.operator === "gt" ? a > t : a < t;

    // Fail closed: a security condition cannot pass on dependencies nobody checked. It passes on the code and
    // the checked packages only, so it is a condition without (complete) data, handled by the onNoData policy.
    if (!failed && scope === "overall" && context.dependencies && DEPENDENCY_SECURITY_METRICS.has(c.metric)) {
      const onNoData: NoDataPolicy = c.onNoData ?? defaultPolicy;

      return { ...base, status: onNoData === "fail" ? "failed" : "no-data", onNoData, reason: context.dependencies };
    }

    return { ...base, status: failed ? "failed" : "passed" };
  });

  return {
    name: gate.name,
    status: conditions.some((c) => c.status === "failed") ? "failed" : "passed",
    conditions,
  };
}

/** Conditions that had no (complete) data and were handled by `policy`. */
export function conditionsWithoutData(result: QualityGateResult, policy: NoDataPolicy): QualityGateConditionResult[] {
  return result.conditions.filter((c) => c.onNoData === policy && c.reason !== undefined);
}
