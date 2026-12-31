import type { QualityGateResult } from "@qualis/schema";
import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GateCondition } from "./GateCondition";
import { useI18n } from "#i18n";

const STATUSES = ["passed", "failed", "no-data"] as const;

/** The quality gate with its conditions. */
export function GateCard({ gate }: { gate: QualityGateResult }) {
  const { t } = useI18n();
  const counts = STATUSES.map((status) => ({
    status,
    count: gate.conditions.filter((c) => c.status === status).length,
  }));

  return (
    <Card>
      <CardHeader
        title={`${t("term.qualityGate")} · ${gate.name}`}
        docs={{ href: "/docs/quality-gate", label: t("help.gate") }}
        subtitle={t("gate.subtitle")}
        action={<StatusBadge status={gate.status} />}
      />
      <div className="flex flex-wrap gap-1.5 border-b border-line bg-soft px-4 py-2.5">
        {counts.map(
          ({ status, count }) =>
            count > 0 && <StatusBadge key={status} status={status} label={t(`gate.count.${status}`, { count })} />,
        )}
      </div>
      <div>
        {gate.conditions.map((condition, i) => (
          <GateCondition key={`${condition.scope} ${condition.metric} ${i}`} condition={condition} />
        ))}
      </div>
    </Card>
  );
}
