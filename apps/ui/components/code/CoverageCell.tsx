import { TriangleAlert } from "@/components/icons";
import { fPct } from "@/lib/format";

export function CoverageCell({ pct, notInReports, excluded }: { pct: number | null; notInReports?: boolean; excluded?: boolean }) {
  if (excluded) {
    return <span className="text-faint" title="Excluded from coverage (coverage.exclude)">—</span>;
  }

  if (pct === null) {
    return <span className="text-faint">—</span>;
  }

  const color = pct >= 80 ? "var(--cov-ok)" : pct >= 50 ? "var(--cov-part)" : "var(--cov-no)";

  return (
    <>
      <span className="tabular">{fPct(pct)}</span>
      {notInReports && <TriangleAlert aria-label="Not in any coverage report: counted as not covered" className="ml-1 inline size-3 text-warning" strokeWidth={1.75} />}
      <span className="minibar">
        <i style={{ width: `${pct}%`, background: color }} />
      </span>
    </>
  );
}
