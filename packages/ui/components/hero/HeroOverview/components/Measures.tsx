import { ComplexityCard } from "@/components/overview/ComplexityCard";
import { CoverageCard } from "@/components/overview/CoverageCard";
import { DebtCard } from "@/components/overview/DebtCard";
import { DuplicationsCard } from "@/components/overview/DuplicationsCard";
import { HotspotsCard } from "@/components/overview/HotspotsCard";
import { IssuesCard } from "@/components/overview/IssuesCard";
import { RatingsCard } from "@/components/overview/RatingsCard";
import { TestsCard } from "@/components/overview/TestsCard";
import { CardGrid } from "@/components/shared/CardGrid";
import type { OverviewView } from "@/lib/overview-view";

/** Every measure of the analysis. */
export function Measures({ view }: { view: OverviewView }) {
  return (
    <div className="grid gap-3.5">
      <CardGrid columns="2-1-1">
        <CoverageCard view={view} />
        <DuplicationsCard view={view} />
        <DebtCard measures={view.measures} />
      </CardGrid>
      <CardGrid columns="7-5">
        <IssuesCard view={view} />
        <RatingsCard view={view} />
      </CardGrid>
      <CardGrid columns="2">
        <ComplexityCard view={view} />
        <HotspotsCard view={view} />
      </CardGrid>
      <TestsCard report={view.report} />
    </div>
  );
}
