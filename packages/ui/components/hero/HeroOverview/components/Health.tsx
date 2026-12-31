import { JoinedTiles } from "@/components/hero/JoinedTiles";
import { CoverageTile } from "@/components/overview/CoverageTile";
import { DebtTile } from "@/components/overview/DebtTile";
import { IssuesTile } from "@/components/overview/IssuesTile";
import { ScopeBar } from "@/components/overview/ScopeBar";
import { Card } from "@/components/shared/Card";
import type { OverviewView } from "@/lib/overview-view";
import { GateTile } from "./GateTile";

/** The four numbers that say how the project is, on its new code or on all of it. */
export function Health({ view }: { view: OverviewView }) {
  return (
    <Card className="mb-3.5">
      <div className="border-b border-line px-4 pt-3 *:mb-3">
        <ScopeBar view={view} />
      </div>
      <JoinedTiles>
        <GateTile view={view} />
        <CoverageTile view={view} />
        <IssuesTile view={view} />
        <DebtTile view={view} />
      </JoinedTiles>
    </Card>
  );
}
