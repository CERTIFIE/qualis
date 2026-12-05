import type { Ratings } from "@qualis/schema";
import { Ring } from "@/components/common/Ring";
import { fInt, fPct } from "@/lib/format";
import { RatingCells } from "./RatingCells";

export function Metrics({ coverage, issues, duplication, ncloc, ratings, coverageLabel }: { coverage: number | null; issues: number; duplication: number | null; ncloc: number; ratings: Ratings; coverageLabel: string }) {
  return (
    <div className="pcard-mid">
      <Ring
        pct={coverage}
        size={72}
        stroke={5}
        small
        center={
          <>
            <b>{coverage === null ? "—" : `${coverage.toFixed(1)}%`}</b>
            <small>coverage</small>
          </>
        }
        label={coverage === null ? "No coverage data" : coverageLabel}
      />
      <div className="pcard-metrics">
        <div>
          <div className="l">Issues</div>
          <div className="v">{fInt(issues)}</div>
        </div>
        <div>
          <div className="l">Duplications</div>
          <div className="v">{fPct(duplication)}</div>
        </div>
        <div>
          <div className="l">Lines of code</div>
          <div className="v">{fInt(ncloc)}</div>
        </div>
        <div className="pm-ratings">
          <div className="l">Ratings</div>
          <RatingCells ratings={ratings} />
        </div>
      </div>
    </div>
  );
}
