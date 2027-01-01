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
import { GateConfigError } from "./gate-config-error.js";
import type { GateContext } from "./gate-context.js";
import { GateValues, type MetricValue } from "./gate-values.js";

/** Why a condition has no data, whether it applies at all, and whether what is missing is the tests or their coverage. */
type NoData = { reason: string; applicable: boolean; missingTests?: boolean };

/** A quality gate: its name, its conditions and its policy for the conditions without data. */
export type GateDefinition = { name: string; conditions: GateCondition[]; onNoData?: NoDataPolicy };

/**
 * Evaluates the quality gate. A condition without data (e.g. coverage without reports, or new code that cannot be
 * determined) is reported as `no-data`, with the reason, and handled by its `onNoData` policy: `ignore` and `warn`
 * (default) do not fail the gate, `fail` does. The stricter default of CI leaves out missing test results and coverage:
 * they fail the gate only when `fail` is asked for. A condition that does not apply (new code on the reference branch
 * itself, or new code disabled) is never failed.
 */
export class QualityGate {
  /** Conditions whose value counts the vulnerabilities of the dependencies too. */
  private static readonly DEPENDENCY_SECURITY_METRICS = new Set<GateMetric>(["securityRating", "vulnerabilities"]);
  private static readonly COVERAGE_METRICS = new Set<GateMetric>(["coverage", "lineCoverage", "branchCoverage"]);

  private constructor(
    private readonly gate: GateDefinition,
    private readonly overall: OverallMeasures,
    private readonly newCode: NewCodeMeasures | null,
    private readonly context: GateContext,
  ) {}

  /** Checks that conditions are consistent (scope supported, rating thresholds on rating metrics). */
  static checkConditions(conditions: GateCondition[]): void {
    for (const c of conditions) {
      if ((c.scope ?? "overall") === "new" && !NEW_CODE_GATE_METRICS.includes(c.metric)) {
        throw new GateConfigError(`Quality gate metric "${c.metric}" is not available on new code`);
      }

      const rating = QualityGate.isRatingMetric(c.metric);

      if (rating !== (typeof c.threshold === "string")) {
        const needed = rating ? "a rating threshold (A-E)" : "a numeric threshold";

        throw new GateConfigError(`Quality gate metric "${c.metric}" needs ${needed}`);
      }
    }
  }

  static evaluate(
    gate: GateDefinition,
    overall: OverallMeasures,
    newCode: NewCodeMeasures | null,
    context: GateContext = {},
  ): QualityGateResult {
    const evaluation = new QualityGate(gate, overall, newCode, context);
    const conditions = gate.conditions.map((c) => evaluation.condition(c));

    return {
      name: gate.name,
      status: conditions.some((c) => c.status === "failed") ? "failed" : "passed",
      conditions,
    };
  }

  private static isRatingMetric(metric: GateMetric): boolean {
    return metric.endsWith("Rating");
  }

  private static toNumber(value: number | Rating): number {
    return typeof value === "number" ? value : RATINGS.indexOf(value) + 1;
  }

  private static withPolicy(onNoData: NoDataPolicy): { status: "failed" | "no-data"; onNoData: NoDataPolicy } {
    return { status: onNoData === "fail" ? "failed" : "no-data", onNoData };
  }

  private condition(c: GateCondition): QualityGateConditionResult {
    const scope = c.scope ?? "overall";
    const actual = this.valueOf(c.metric, scope);
    const base = { metric: c.metric, scope, operator: c.operator, threshold: c.threshold, actual };

    if (actual === null) {
      const { reason, applicable, missingTests } = this.noDataReason(c, scope);

      return { ...base, ...QualityGate.withPolicy(applicable ? this.policy(c, missingTests) : "ignore"), reason };
    }

    const a = QualityGate.toNumber(actual);
    const t = QualityGate.toNumber(c.threshold);
    const failed = c.operator === "gt" ? a > t : a < t;

    // Fail closed: a security condition cannot pass on dependencies nobody checked. It passes on the code and
    // the checked packages only, so it is a condition without (complete) data, handled by the onNoData policy.
    if (
      !failed &&
      scope === "overall" &&
      this.context.dependencies &&
      QualityGate.DEPENDENCY_SECURITY_METRICS.has(c.metric)
    ) {
      return {
        ...base,
        ...QualityGate.withPolicy(this.policy(c)),
        reason: this.context.dependencies,
      };
    }

    return { ...base, status: failed ? "failed" : "passed" };
  }

  /** The policy of a condition without data: its own, the one asked for, the gate's, or the default. */
  private policy(c: GateCondition, missingTests = false): NoDataPolicy {
    const byDefault = missingTests ? "warn" : (this.context.onNoDataDefault ?? "warn");

    return c.onNoData ?? this.context.onNoData ?? this.gate.onNoData ?? byDefault;
  }

  private valueOf(metric: GateMetric, scope: "overall" | "new"): MetricValue {
    if (scope === "overall") {
      return GateValues.overall(metric, this.overall);
    }

    return this.newCode ? GateValues.newCode(metric, this.newCode) : null;
  }

  /** Why a condition has no data, and whether it applies at all (a condition that does not apply is never failed). */
  private noDataReason(c: GateCondition, scope: "overall" | "new"): NoData {
    if (scope === "new" && !this.newCode) {
      const status = this.context.newCode;

      return status
        ? { reason: status.message, applicable: status.status === "unavailable" }
        : { reason: "no new code", applicable: true };
    }

    if (QualityGate.COVERAGE_METRICS.has(c.metric)) {
      return this.overall.coverage
        ? { reason: "no new lines to cover", applicable: false }
        : { reason: this.context.coverage ?? "no coverage report", applicable: true, missingTests: true };
    }

    if (c.metric === "uncheckedDependencies") {
      return { reason: "the dependency check is disabled", applicable: false };
    }

    if (c.metric === "testFailures" || c.metric === "testSuccessDensity") {
      return {
        reason: this.overall.tests ? "no test was executed" : (this.context.tests ?? "no test report"),
        applicable: true,
        missingTests: true,
      };
    }

    if (scope === "new" && this.newCode?.ncloc === 0) {
      return { reason: "no new lines of code", applicable: false };
    }

    return { reason: "no data", applicable: true };
  }
}
