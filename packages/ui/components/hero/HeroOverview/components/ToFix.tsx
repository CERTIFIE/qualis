import Link from "next/link";
import { IssueDetail } from "@/components/hero/IssueDetail";
import { Panes } from "@/components/hero/Panes";
import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import { Looks } from "@/components/shared/lib/looks";
import { GateCauses } from "@/components/hero/HeroOverview/lib/gate-causes";
import { ChevronRight, CircleCheck } from "@/lib/icons";
import { IssueOrder } from "@/lib/issue-order";
import type { OverviewPageProps } from "@/types/overview-page-props";
import { CauseRows } from "./CauseRows";
import { FailedCondition } from "./FailedCondition";
import { useI18n } from "#i18n";

/** The other issues shown; the rest are on their page. */
const SHOWN = 10;

/** What makes the quality gate fail, then the other issues, with the one chosen beside them. */
export function ToFix({ view, loaded }: OverviewPageProps) {
  const { t } = useI18n();
  const failed = view.report.qualityGate.conditions.filter((c) => c.status === "failed");
  const blocking = new Set(failed.flatMap((c) => GateCauses.of(view.report, c).issues));
  const others = IssueOrder.sort(
    view.issues.filter((issue) => !blocking.has(issue)),
    "severity",
  );
  const selected = view.report.issues.find((issue) => issue.id === view.query.issue);

  return (
    <Panes
      detail={selected && <IssueDetail loaded={loaded} issue={selected} closeHref={view.self({ issue: undefined })} />}
    >
      {failed.length > 0 && (
        <Card className="mb-3.5">
          <CardHeader title={t("overview.toPass")} subtitle={t("overview.toMeet", { count: failed.length })} />
          {failed.map((condition) => (
            <FailedCondition key={`${condition.scope} ${condition.metric}`} view={view} condition={condition} />
          ))}
        </Card>
      )}
      <Card>
        {others.length ? (
          <>
            <CardHeader
              title={failed.length ? t("overview.alsoToLookAt") : t("overview.toLookAt")}
              subtitle={t(view.isNew ? "overview.othersNew" : "overview.othersAll", { count: others.length })}
              action={
                <Link className={Looks.BUTTON_SMALL} href={view.issuesLink()}>
                  {t("overview.openIssues")} <ChevronRight aria-hidden />
                </Link>
              }
            />
            <CauseRows view={view} issues={others.slice(0, SHOWN)} />
          </>
        ) : (
          <Empty icon={CircleCheck} title={failed.length ? t("overview.noOthers") : t("overview.nothing")}>
            {view.isNew ? t("overview.noOthersNew") : t("overview.noOthersFound")}
          </Empty>
        )}
      </Card>
    </Panes>
  );
}
