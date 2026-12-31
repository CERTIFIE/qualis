import type { QualityGateConditionResult } from "@qualis/schema";
import type { I18n } from "@/lib/i18n/i18n";
import { Vocabulary, type MetricKind } from "@/lib/vocabulary";

/** Says the conditions of the quality gate in words. */
export class GateConditionText {
  private static readonly COVERAGE = new Set<string>(["coverage", "lineCoverage", "branchCoverage"]);
  private readonly i18n: I18n;

  constructor(i18n: I18n) {
    this.i18n = i18n;
  }

  /** A value of a metric; ratings are letters already. */
  value(value: number | string, kind: MetricKind): string {
    if (typeof value === "string") {
      return value;
    }

    const { format } = this.i18n;

    switch (kind) {
      case "pct":
        return format.percent(value);
      case "debt":
        return format.debt(value);
      default:
        return format.integer(value);
    }
  }

  /** When the condition fails: `fails below 80.0%`. */
  threshold({ metric, operator, threshold }: QualityGateConditionResult): string {
    const { t } = this.i18n;
    const kind = Vocabulary.METRIC_KIND[metric];

    if (kind === "rating") {
      return t("gate.worseThan", { rating: String(threshold) });
    }

    return t(operator === "gt" ? "gate.failsAbove" : "gate.failsBelow", { limit: this.value(threshold, kind) });
  }

  /** Why the condition was not evaluated; null when it was. */
  noData(condition: QualityGateConditionResult): string | null {
    const { actual, reason, onNoData } = condition;

    if (reason) {
      return onNoData === "warn" ? this.i18n.t("gate.notEvaluated", { reason }) : reason;
    }

    return actual === null ? this.missing(condition) : null;
  }

  /** What was missing, for reports written before they said it. */
  private missing({ scope, metric }: QualityGateConditionResult): string {
    const { t } = this.i18n;

    if (scope === "new") {
      return t("missing.newCode");
    }

    if (metric.startsWith("test")) {
      return t("missing.testsShort");
    }

    return GateConditionText.COVERAGE.has(metric) ? t("missing.coverageShort") : t("missing.data");
  }
}
