import { Hourglass } from "@/lib/icons";
import { DebtMeter } from "@/components/shared/DebtMeter";
import { Tile } from "@/components/shared/Tile";
import type { OverviewView } from "@/lib/overview-view";
import { TrendDelta } from "./lib/trend-delta";
import { useI18n } from "#i18n";

export function DebtTile({ view }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { technicalDebtMinutes: debt, debtRatio, ratings } = view.measures;

  return (
    <Tile
      icon={Hourglass}
      label={t("term.technicalDebt")}
      value={format.debt(debt)}
      sub={t("debt.ratio", { ratio: format.percent(debtRatio, 2) })}
      href={view.issuesLink("code-smell")}
      visual={<DebtMeter ratio={debtRatio} rating={ratings.maintainability} />}
      delta={view.isNew ? null : TrendDelta.between(debt, view.previous?.debt, true, (v) => format.debt(v))}
    />
  );
}
