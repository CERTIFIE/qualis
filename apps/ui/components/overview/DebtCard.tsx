

import { CardHeader } from "@/components/common/CardHeader";
import { RatingBadge } from "@/components/common/RatingBadge";
import { fDebt, fInt, fPct } from "@/lib/format";
import { DebtBands } from "./DebtBands";
import { scopeMeasures, type OverviewCardProps } from "./model";

/** Technical debt card: remediation effort and debt ratio. */
export function DebtCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const m = scopeMeasures(report, isNew);
  const mai = m.ratings.maintainability;

  return (
    <div className="card">
      <CardHeader title="Technical debt" subtitle="Remediation effort of the code smells" docs={{ href: "/docs/ratings#technical-debt", label: "How technical debt is estimated" }} />
      <div className="card-bd">
        <div className="big-num">{fDebt(m.technicalDebtMinutes)}</div>
        <div className="mt-1 text-[12.5px] text-faint">
          {fInt(m.technicalDebtMinutes)} min over {fInt(m.ncloc)} lines of code
        </div>
        <div className="mt-4 flex items-center justify-between text-[13px]">
          <span>Debt ratio</span>
          <b className="tabular inline-flex items-center gap-1.5 font-medium">
            {fPct(m.debtRatio, 2)} → <RatingBadge rating={mai} />
          </b>
        </div>
        <DebtBands ratio={m.debtRatio} />
      </div>
    </div>
  );
}
