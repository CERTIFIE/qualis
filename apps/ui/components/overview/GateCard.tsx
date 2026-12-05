

import { METRIC } from "@/lib/vocab";
import type { GateMetric } from "@qualis/schema";
import { cx } from "@/components/ui";
import { CardHeader } from "@/components/common/CardHeader";
import { RatingBadge } from "@/components/common/RatingBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fmtMetric, noDataReason, thresholdText, type OverviewCardProps } from "./model";

/** Quality gate card: status and every condition with its threshold and actual value. */
export function GateCard({ report }: { report: OverviewCardProps["report"] }) {
  const gate = report.qualityGate;
  const counts = { passed: 0, failed: 0, "no-data": 0 };

  for (const c of gate.conditions) {
    counts[c.status]++;
  }

  return (
    <div className="card">
      <CardHeader title={`Quality gate · ${gate.name}`} docs={{ href: "/docs/quality-gate", label: "How the quality gate works" }} subtitle="Fails when at least one condition fails; conditions without data fail it only with onNoData: fail (or --strict)." action={<StatusBadge status={gate.status} />} />
      <div className="gate-sum">
        {counts.passed > 0 && <StatusBadge status="passed" label={`${counts.passed} passed`} />}
        {counts.failed > 0 && <StatusBadge status="failed" label={`${counts.failed} failed`} />}
        {counts["no-data"] > 0 && <StatusBadge status="no-data" label={`${counts["no-data"]} no data`} />}
      </div>
      <div>
        {gate.conditions.map((c, i) => {
          const meta = METRIC[c.metric as GateMetric];

          return (
            <div key={i} className={cx("cond", c.status)}>
              <div>
                <div className="nm">
                  {meta.label}
                  <span className={cx("scope-tag", c.scope === "new" && "new")}>{c.scope === "new" ? "New code" : "Overall"}</span>
                </div>
                <div className="th">
                  {thresholdText(c)}
                  {(c.actual === null || c.reason) && <i> · {noDataReason(c)}</i>}
                </div>
              </div>
              <div className="act">{c.actual === null ? <span className="muted">—</span> : meta.kind === "rating" ? <RatingBadge rating={c.actual as "A"} size="md" /> : fmtMetric(c.actual, meta.kind)}</div>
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
