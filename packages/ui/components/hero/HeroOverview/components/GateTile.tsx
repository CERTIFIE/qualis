import { GateStatus } from "@/components/shared/lib/gate-status";
import { Tile } from "@/components/shared/Tile";
import type { OverviewView } from "@/lib/overview-view";
import { useI18n } from "#i18n";

const DOTS = { passed: "bg-good", failed: "bg-danger", "no-data": "bg-line-strong" } as const;

/** The quality gate, with a dot for each of its conditions. */
export function GateTile({ view }: { view: OverviewView }) {
  const { t } = useI18n();
  const { status, conditions } = view.report.qualityGate;
  const { icon } = GateStatus.BADGE[status];
  const failed = conditions.filter((c) => c.status === "failed").length;

  return (
    <Tile
      icon={icon}
      label={t("term.qualityGate")}
      value={<span className={status === "failed" ? "text-danger" : "text-good"}>{t(`status.${status}`)}</span>}
      sub={
        failed
          ? t("overview.conditionsFail", { failed, count: conditions.length })
          : t("count.conditions", { count: conditions.length })
      }
      visual={
        <span className="flex flex-wrap gap-1.5 pt-1.5" aria-hidden>
          {conditions.map((condition, i) => (
            <i
              key={`${condition.scope} ${condition.metric} ${i}`}
              className={`size-2.5 rounded-full ${DOTS[condition.status]}`}
            />
          ))}
        </span>
      }
    />
  );
}
