import { ActivityCard } from "@/components/overview/ActivityCard";
import { AnalysisCard } from "@/components/overview/AnalysisCard";
import { SizeTile } from "@/components/overview/SizeTile";
import { CardGrid } from "@/components/shared/CardGrid";
import type { OverviewView } from "@/lib/overview-view";

/** How the project changed, and how it was analysed. */
export function History({ view }: { view: OverviewView }) {
  return (
    <CardGrid columns="7-5">
      <ActivityCard view={view} />
      <div className="grid content-start gap-3.5">
        <SizeTile view={view} />
        <AnalysisCard report={view.report} />
      </div>
    </CardGrid>
  );
}
