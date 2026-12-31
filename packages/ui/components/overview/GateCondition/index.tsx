import type { QualityGateConditionResult, Rating } from "@qualis/schema";
import { Looks } from "@/components/shared/lib/looks";
import { RatingBadge } from "@/components/shared/RatingBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ClassNames } from "@/lib/class-names";
import { GateConditionText } from "./lib/gate-condition-text";
import { Vocabulary } from "@/lib/vocabulary";
import { useI18n } from "#i18n";

/** The value measured: a dash without data, the badge of a rating, a number. */
function actualOf({ metric, actual }: QualityGateConditionResult, says: GateConditionText) {
  if (actual === null) {
    return <span className="text-faint">—</span>;
  }

  const isRating = (value: number | Rating): value is Rating => typeof value === "string";

  return isRating(actual) ? (
    <RatingBadge rating={actual} size="md" />
  ) : (
    says.value(actual, Vocabulary.METRIC_KIND[metric])
  );
}

/** A condition of the quality gate: what it asks, what was measured, how it went. */
export function GateCondition({ condition }: { condition: QualityGateConditionResult }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { metric, scope, status } = condition;
  const says = new GateConditionText(i18n);
  const noData = says.noData(condition);

  return (
    <div
      className={ClassNames.join(
        "grid grid-cols-[1fr_auto_auto] items-center gap-3.5 border-b border-line px-4 py-[11px] last:border-b-0 phone:grid-cols-[1fr_auto] phone:px-3.5",
        status === "failed" && "shadow-[inset_2px_0_0_var(--danger)]",
      )}
    >
      <div>
        <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
          {t(`metric.${metric}`)}
          <span
            className={ClassNames.join(
              Looks.LABEL,
              "rounded-sm border-[0.5px] px-[5px] text-[9.5px]",
              scope === "new" ? "border-accent/35 text-accent" : "border-line-strong text-faint",
            )}
          >
            {scope === "new" ? t("term.newCode") : t("term.overall")}
          </span>
        </div>
        <div className="mt-px text-[12px] text-faint">
          {says.threshold(condition)}
          {noData && <i> · {noData}</i>}
        </div>
      </div>
      <div className="min-w-16 text-right text-[15px] tabular-nums phone:col-start-1 phone:text-left phone:text-[14px]">
        {actualOf(condition, says)}
      </div>
      <div className="phone:col-start-2 phone:row-start-1 phone:row-end-3">
        <StatusBadge status={status} />
      </div>
    </div>
  );
}
