import type { Report } from "@qualis/schema";
import type { HistoryPoint } from "./HistoryChart";
import { ActivityCard } from "./overview/ActivityCard";
import { AnalysisCard } from "./overview/AnalysisCard";
import { ComplexityCard } from "./overview/ComplexityCard";
import { CoverageCard } from "./overview/CoverageCard";
import { DebtCard } from "./overview/DebtCard";
import { DuplicationsCard } from "./overview/DuplicationsCard";
import { GateCard } from "./overview/GateCard";
import { HotspotsCard } from "./overview/HotspotsCard";
import { IssuesCard } from "./overview/IssuesCard";
import type { OverviewLinks } from "./overview/model";
import { NoNewCode } from "./overview/NoNewCode";
import { OverviewTiles } from "./overview/OverviewTiles";
import { RatingsCard } from "./overview/RatingsCard";
import { ScopeBar } from "./overview/ScopeBar";
import { SecurityNote } from "./overview/SecurityNote";
import { TestsCard } from "./overview/TestsCard";

export type { HistoryMetric, OverviewLinks } from "./overview/model";

/** Overview of a project: gate, ratings, coverage, duplications, debt, issues, tests, complexity, hotspots and history. */
export function Overview({
  report,
  history,
  scope: scopeParam,
  hotspot: hotspotParam,
  historyMetric: historyParam,
  links,
}: {
  report: Report;
  /** Oldest first; the last point is this report. */
  history: HistoryPoint[];
  scope?: string | undefined;
  hotspot?: string | undefined;
  historyMetric?: string | undefined;
  links: OverviewLinks;
}) {
  const nc = report.measures.newCode;
  const scope = scopeParam === "new" || scopeParam === "overall" ? scopeParam : nc ? "new" : "overall";
  const isNew = scope === "new";
  const card = { report, isNew, links };

  if (isNew && !nc) {
    return <NoNewCode {...card} />;
  }

  return (
    <>
      <ScopeBar {...card} />
      <SecurityNote report={report} />
      <OverviewTiles {...card} history={history} />
      <div className="cards split-7-5 mt">
        <GateCard report={report} />
        <RatingsCard {...card} />
      </div>
      <div className="cards split-2-1-1 mt">
        <CoverageCard report={report} isNew={isNew} />
        <DuplicationsCard report={report} isNew={isNew} />
        <DebtCard report={report} isNew={isNew} />
      </div>
      <div className="cards split-7-5 mt">
        <IssuesCard {...card} />
        <TestsCard report={report} />
      </div>
      <div className="cards g2 mt">
        <ComplexityCard report={report} isNew={isNew} />
        <HotspotsCard report={report} links={links} hotspot={hotspotParam} />
      </div>
      <div className="cards split-7-5 mt">
        <ActivityCard history={history} links={links} historyMetric={historyParam} />
        <AnalysisCard report={report} />
      </div>
    </>
  );
}
