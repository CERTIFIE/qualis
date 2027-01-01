import type { GateMetric, QualityGateConditionResult, QualityGateResult } from "@qualis/schema";
import type { GateReason, GateSource } from "@/types/gate-reason";
import type { I18n } from "./i18n/i18n";
import { Vocabulary, type CountMetric } from "./vocabulary";

/** A reason in words, and in the words that the same reason of another project has. */
type Written = { text: string; kind: string };

/** Says why quality gates fail, from their failed conditions. */
export class GateReasons {
  /** How many reasons a card names. */
  private static readonly SHOWN = 3;
  private readonly i18n: I18n;

  constructor(i18n: I18n) {
    this.i18n = i18n;
  }

  /** The reasons of one gate, what is missing first; none when it passed. */
  static of({ conditions }: Pick<QualityGateResult, "conditions">): GateReason[] {
    const failed = conditions.filter(({ status }) => status === "failed");
    const missing = new Set(
      failed.filter(({ actual }) => actual === null).map(({ metric }) => GateReasons.source(metric)),
    );
    const measured = failed.filter(({ actual }) => actual !== null);

    return [
      ...(missing.size > 0 ? [{ missing: [...missing], condition: null }] : []),
      ...measured.map((condition) => ({ missing: [], condition })),
    ];
  }

  /** The reasons of one project in a line. */
  line(reasons: readonly GateReason[]): string {
    return this.join(reasons.map((reason) => this.write(reason).text));
  }

  /** That a gate fails, with the reasons when the report gives them. */
  sentence(start: string, reasons: readonly GateReason[]): string {
    return reasons.length > 0 ? this.i18n.t("gate.because", { start, reasons: this.line(reasons) }) : start;
  }

  /**
   * The reasons of the projects of a solution that fail, in a line: those of the only one, or each reason with how many
   * projects have it, the most common first.
   */
  across(projects: ReadonlyArray<readonly GateReason[]>): string {
    if (projects.length === 1) {
      return projects.map((reasons) => this.line(reasons)).join("");
    }

    const { t } = this.i18n;
    const counts = new Map<string, number>();

    for (const kind of projects.flatMap((reasons) => [...new Set(reasons.map((r) => this.write(r).kind))])) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }

    return this.join(
      [...counts]
        .sort(([, a], [, b]) => b - a)
        .map(([reason, count]) =>
          count === projects.length ? t("gate.ofAll", { reason }) : t("gate.ofSome", { reason, count }),
        ),
    );
  }

  private join(texts: readonly string[]): string {
    const more = texts.length - GateReasons.SHOWN;
    const shown = texts.slice(0, GateReasons.SHOWN);

    return [...shown, ...(more > 0 ? [this.i18n.t("gate.more", { count: more })] : [])].join(" · ");
  }

  /** Where the value of a metric comes from. */
  private static source(metric: GateMetric): GateSource {
    if (metric.startsWith("test")) {
      return "test";
    }

    return metric.toLowerCase().endsWith("coverage") ? "coverage" : metric;
  }

  private write({ missing, condition }: GateReason): Written {
    if (!condition) {
      return this.missing(missing);
    }

    const { metric } = condition;

    return Vocabulary.isCount(metric) ? this.count(condition, metric) : this.value(condition);
  }

  /** One reason for everything that was not measured: `No coverage or test data`. */
  private missing(sources: readonly GateSource[]): Written {
    const { t } = this.i18n;
    const names = sources
      .map((source) => t(`gate.source.${source}`))
      .reduce((first, next) => (first ? t("gate.or", { first, next }) : next), "");
    const text = t("gate.noDataOf", { sources: names });

    return { text, kind: text };
  }

  private count({ scope, threshold, actual }: QualityGateConditionResult, metric: CountMetric): Written {
    const { t } = this.i18n;
    const part = scope === "new" ? "new" : "all";
    const reason = t(`gate.${part}.${metric}`, { count: Number(actual) });

    return {
      text: threshold === 0 ? reason : t("gate.limited", { reason, limit: String(threshold) }),
      kind: scope === "new" ? t(`gate.newKind.${metric}`) : t(`metric.${metric}`),
    };
  }

  private value({ metric, scope, operator, threshold, actual }: QualityGateConditionResult): Written {
    const { t } = this.i18n;
    const label = t(`metric.${metric}`);
    const subject = scope === "new" ? t("gate.ofNewCode", { metric: label }) : label;
    // A rating is a letter: whatever the operator says, the worse one is under the limit.
    const isAbove = operator === "gt" && Vocabulary.METRIC_KIND[metric] !== "rating";

    return {
      text: t("gate.measured", {
        subject,
        value: this.number(actual ?? "", metric),
        limit: this.number(threshold, metric),
      }),
      kind: t(isAbove ? "gate.above" : "gate.below", { subject }),
    };
  }

  private number(value: number | string, metric: GateMetric): string {
    const { format } = this.i18n;

    if (typeof value === "string") {
      return value;
    }

    return Vocabulary.METRIC_KIND[metric] === "debt" ? format.debt(value) : format.percent(value);
  }
}
