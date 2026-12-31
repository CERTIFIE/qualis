import { CardGrid } from "@/components/shared/CardGrid";
import { PageWidth } from "@/components/shared/PageWidth";
import type { OverviewPageProps } from "@/types/overview-page-props";
import { ActivityCard } from "./ActivityCard";
import { AnalysisCard } from "./AnalysisCard";
import { ComplexityCard } from "./ComplexityCard";
import { CoverageCard } from "./CoverageCard";
import { CoverageTile } from "./CoverageTile";
import { DebtCard } from "./DebtCard";
import { DebtTile } from "./DebtTile";
import { DuplicationsCard } from "./DuplicationsCard";
import { GateCard } from "./GateCard";
import { HotspotsCard } from "./HotspotsCard";
import { IssuesCard } from "./IssuesCard";
import { IssuesTile } from "./IssuesTile";
import { NoNewCode } from "./NoNewCode";
import { RatingsCard } from "./RatingsCard";
import { ScopeBar } from "./ScopeBar";
import { SecurityWarnings } from "./SecurityWarnings";
import { SizeTile } from "./SizeTile";
import { TestsCard } from "./TestsCard";

/** An analysis at a glance, on its new code or on all of it: every card of it, one under the other. */
export function ReadOverview({ view }: OverviewPageProps) {
  const { report } = view;

  if (view.isNew && !view.newCode) {
    return (
      <PageWidth>
        <ScopeBar view={view} />
        <CardGrid columns="7-5">
          <GateCard gate={report.qualityGate} />
          <NoNewCode overallHref={view.self({ scope: "overall" })} />
        </CardGrid>
      </PageWidth>
    );
  }

  return (
    <PageWidth>
      <ScopeBar view={view} />
      <SecurityWarnings diagnostics={report.diagnostics} />
      <CardGrid columns="4">
        <IssuesTile view={view} />
        <DebtTile view={view} />
        <CoverageTile view={view} />
        <SizeTile view={view} />
      </CardGrid>
      <CardGrid columns="7-5" className="mt-3.5">
        <GateCard gate={report.qualityGate} />
        <RatingsCard view={view} />
      </CardGrid>
      <CardGrid columns="2-1-1" className="mt-3.5">
        <CoverageCard view={view} />
        <DuplicationsCard view={view} />
        <DebtCard measures={view.measures} />
      </CardGrid>
      <CardGrid columns="7-5" className="mt-3.5">
        <IssuesCard view={view} />
        <TestsCard report={report} />
      </CardGrid>
      <CardGrid columns="2" className="mt-3.5">
        <ComplexityCard view={view} />
        <HotspotsCard view={view} />
      </CardGrid>
      <CardGrid columns="7-5" className="mt-3.5">
        <ActivityCard view={view} />
        <AnalysisCard report={report} />
      </CardGrid>
    </PageWidth>
  );
}
