import { CardBody } from "@/components/shared/CardBody";
import { Ring } from "@/components/shared/Ring";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { OverviewView } from "@/lib/overview-view";
import { NoDuplications } from "@/components/overview/NoDuplications";
import { useI18n } from "#i18n";

/** The duplicated lines of the scope as a ring; on overall code also blocks and files. */
export function DuplicationFigures({ view }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { overall, newCode, report } = view;
  const { duplicatedLinesDensity: density, duplicatedLines: lines } = newCode ?? overall.duplication;
  const parameters = report.analysis.parameters?.duplication;
  const { duplicatedBlocks, duplicatedFiles } = overall.duplication;

  return (
    <CardBody className="grid justify-items-center gap-3 text-center">
      <Ring
        pct={density}
        size={108}
        stroke={7}
        color="var(--dup)"
        center={
          <>
            <b>{format.percent(density)}</b>
            <small>{t("duplications.duplicated")}</small>
          </>
        }
        label={t("duplications.value", { density: format.percent(density) })}
      />
      <div className="text-[13px] text-muted">
        {t("count.lines", { count: lines })}
        {!newCode &&
          ` · ${t("count.blocks", { count: duplicatedBlocks })} · ${t("count.files", { count: duplicatedFiles })}`}
      </div>
      {lines === 0 && <StatusBadge status="passed" label={t("duplications.none")} />}
      {lines === 0 && !newCode && parameters && <NoDuplications parameters={parameters} measures={overall} />}
    </CardBody>
  );
}
