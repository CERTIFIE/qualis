import { GateCard } from "@/components/overview/GateCard";
import { NoNewCode } from "@/components/overview/NoNewCode";
import { ScopeBar } from "@/components/overview/ScopeBar";
import { SecurityWarnings } from "@/components/overview/SecurityWarnings";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import type { OverviewPageProps } from "@/types/overview-page-props";
import { Health } from "./components/Health";
import { History } from "./components/History";
import { Measures } from "./components/Measures";
import { ToFix } from "./components/ToFix";
import { useI18n } from "#i18n";

/** The part of the Overview that the address asks for; what to fix without one. */
function partOf({ view, loaded }: OverviewPageProps) {
  switch (view.query.tab) {
    case "conditions":
      return { tab: "conditions", part: <GateCard gate={view.report.qualityGate} /> };
    case "measures":
      return { tab: "measures", part: <Measures view={view} /> };
    case "history":
      return { tab: "history", part: <History view={view} /> };
    default:
      return { tab: "fix", part: <ToFix view={view} loaded={loaded} /> };
  }
}

/** An analysis at a glance: how the project is, then one part at a time, what to fix first. */
export function HeroOverview({ view, loaded }: OverviewPageProps) {
  const { t } = useI18n();

  if (view.isNew && !view.newCode) {
    return (
      <PageWidth>
        <Card className="mb-3.5 px-4 pt-[18px]">
          <ScopeBar view={view} />
        </Card>
        <NoNewCode overallHref={view.self({ scope: "overall" })} />
      </PageWidth>
    );
  }

  const { tab, part } = partOf({ view, loaded });
  const tabs = {
    fix: t("overview.tabFix"),
    conditions: t("overview.tabConditions"),
    measures: t("overview.tabMeasures"),
    history: t("overview.tabHistory"),
  };

  return (
    <PageWidth>
      <Health view={view} />
      <SecurityWarnings diagnostics={view.report.diagnostics} />
      <div className="mb-3.5 max-w-full">
        <SegmentedLinks
          label={t("page.overview")}
          options={tabs}
          current={tab}
          hrefOf={(key) => view.self({ tab: key === "fix" ? undefined : key, issue: undefined })}
        />
      </div>
      {part}
    </PageWidth>
  );
}
