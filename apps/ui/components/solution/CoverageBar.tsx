import { fPct } from "@/lib/format";
import { type SolutionMetrics } from "@/lib/solutions";

/** Coverage weighted by lines to cover, with a red tick at the project with the lowest coverage. */
export function CoverageBar({ m }: { m: SolutionMetrics }) {
  if (m.coverage === null) {
    return null;
  }

  const low = m.lowestCoverage;

  return (
    <div className="meter" role="img" aria-label={`Coverage ${fPct(m.coverage)} weighted by lines to cover${low ? `; lowest ${low.name} ${fPct(low.coverage)}` : ""}.`}>
      <div className="m-track">
        <i className="m-fill" style={{ width: `${Math.min(100, m.coverage)}%` }} />
        {low && <span className="m-mark lo" style={{ left: `${Math.min(100, low.coverage)}%` }} title={`Lowest: ${low.name}`} />}
      </div>
      <div className="m-ends">
        <span>weighted</span>
        {low && <span>lowest {fPct(low.coverage)}</span>}
      </div>
    </div>
  );
}
