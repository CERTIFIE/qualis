import { useTranslations } from "next-intl";
import { METRIC_KIND } from "@/lib/vocab";
import type { GateMetric } from "@qualis/schema";
import { cx } from "@/components/ui";
import { CardHeader } from "@/components/common/CardHeader";
import { RatingBadge } from "@/components/common/RatingBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fmtMetric, noDataReason, thresholdText, type OverviewCardProps } from "./model";

/** Quality gate card: status and every condition with its threshold and actual value. */
export function GateCard({ report }: { report: OverviewCardProps["report"] }) {
  const t = useTranslations("overview");
  const tm = useTranslations("vocab.metric");
  const gate = report.qualityGate;
  const counts = { passed: 0, failed: 0, "no-data": 0 };

  for (const c of gate.conditions) {
    counts[c.status]++;
  }

  return (
    <div className="card">
      <CardHeader title={t("gate.title", { name: gate.name })} docs={{ href: "/docs/quality-gate", label: t("gate.docs") }} subtitle={t("gate.subtitle")} action={<StatusBadge status={gate.status} />} />
      <div className="gate-sum">
        {counts.passed > 0 && <StatusBadge status="passed" label={t("gate.passed", { count: counts.passed })} />}
        {counts.failed > 0 && <StatusBadge status="failed" label={t("gate.failed", { count: counts.failed })} />}
        {counts["no-data"] > 0 && <StatusBadge status="no-data" label={t("gate.noDataCount", { count: counts["no-data"] })} />}
      </div>
      <div>
        {gate.conditions.map((c, i) => {
          const metric = c.metric as GateMetric;
          const kind = METRIC_KIND[metric];

          return (
            <div key={i} className={cx("cond", c.status)}>
              <div>
                <div className="nm">
                  {tm(metric)}
                  <span className={cx("scope-tag", c.scope === "new" && "new")}>{c.scope === "new" ? t("scope.newShort") : t("scope.overallShort")}</span>
                </div>
                <div className="th">
                  {thresholdText(c, t)}
                  {(c.actual === null || c.reason) && <i> · {noDataReason(c, t)}</i>}
                </div>
              </div>
              <div className="act">{c.actual === null ? <span className="muted">—</span> : kind === "rating" ? <RatingBadge rating={c.actual as "A"} size="md" /> : fmtMetric(c.actual, kind)}</div>
              <div className="st">
                <StatusBadge status={c.status} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
