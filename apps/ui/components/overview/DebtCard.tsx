import { useTranslations } from "next-intl";
import { CardHeader } from "@/components/common/CardHeader";
import { RatingBadge } from "@/components/common/RatingBadge";
import { fDebt, fInt, fPct } from "@/lib/format";
import { DebtBands } from "./DebtBands";
import { scopeMeasures, type OverviewCardProps } from "./model";

/** Technical debt card: remediation effort and debt ratio. */
export function DebtCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const t = useTranslations("overview.debt");
  const m = scopeMeasures(report, isNew);
  const mai = m.ratings.maintainability;

  return (
    <div className="card">
      <CardHeader title={t("title")} subtitle={t("subtitle")} docs={{ href: "/docs/ratings#technical-debt", label: t("docs") }} />
      <div className="card-bd">
        <div className="big-num">{fDebt(m.technicalDebtMinutes)}</div>
        <div className="mt-1 text-[12.5px] text-faint">
          {t("minutes", { minutes: fInt(m.technicalDebtMinutes), ncloc: fInt(m.ncloc) })}
        </div>
        <div className="mt-4 flex items-center justify-between text-[13px]">
          <span>{t("ratio")}</span>
          <b className="tabular inline-flex items-center gap-1.5 font-medium">
            {fPct(m.debtRatio, 2)} → <RatingBadge rating={mai} />
          </b>
        </div>
        <DebtBands ratio={m.debtRatio} />
      </div>
    </div>
  );
}
