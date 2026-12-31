import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import { RatingBadge } from "@/components/shared/RatingBadge";
import type { OverviewView } from "@/lib/overview-view";
import { DebtScale } from "./components/DebtScale";
import { useI18n } from "#i18n";

export function DebtCard({ measures }: { measures: OverviewView["measures"] }) {
  const { t, format } = useI18n();
  const { technicalDebtMinutes: debt, debtRatio, ncloc, ratings } = measures;

  return (
    <Card>
      <CardHeader
        title={t("term.technicalDebt")}
        subtitle={t("debt.subtitle")}
        docs={{ href: "/docs/ratings#technical-debt", label: t("help.debt") }}
      />
      <CardBody>
        <div className="text-[32px] leading-[1.05] font-normal tracking-[-0.03em] tabular-nums">
          {format.debt(debt)}
        </div>
        <div className="mt-1 text-[12.5px] text-faint">{t("debt.over", { minutes: debt, count: ncloc })}</div>
        <div className="mt-4 flex items-center justify-between text-[13px]">
          <span>{t("metric.debtRatio")}</span>
          <b className="tabular-nums inline-flex items-center gap-1.5 font-medium">
            {format.percent(debtRatio, 2)} → <RatingBadge rating={ratings.maintainability} />
          </b>
        </div>
        <DebtScale ratio={debtRatio} />
      </CardBody>
    </Card>
  );
}
