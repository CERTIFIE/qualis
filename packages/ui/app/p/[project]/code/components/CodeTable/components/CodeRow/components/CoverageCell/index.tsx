import { TriangleAlert } from "@/lib/icons";
import { Geometry } from "@/lib/geometry";
import type { CoverageCellProps } from "./types/coverage-cell-props";
import { useI18n } from "#i18n";

/** The colour of a coverage: good from 80%, fair from 50%. */
function colorOf(pct: number): string {
  if (pct >= 80) {
    return "bg-(--cov-ok)";
  }

  return pct >= 50 ? "bg-(--cov-part)" : "bg-(--cov-no)";
}

/** The coverage of a row as a number and a small bar. */
export function CoverageCell({ pct, notInReports, excluded }: CoverageCellProps) {
  const { t, format } = useI18n();

  if (excluded) {
    return (
      <span className="text-faint" title={t("code.excluded")}>
        —
      </span>
    );
  }

  if (pct === null) {
    return <span className="text-faint">—</span>;
  }

  return (
    <>
      <span className="tabular-nums">{format.percent(pct)}</span>
      {notInReports && (
        <TriangleAlert
          aria-label={t("code.notInReports")}
          className="ml-1 inline size-3 text-warning"
          strokeWidth={1.75}
        />
      )}
      <span className="ml-2 inline-block h-1 w-12 overflow-hidden rounded-xs bg-line align-middle">
        <i className={`block h-full ${colorOf(pct)}`} {...Geometry.of({ width: `${pct}%` })} />
      </span>
    </>
  );
}
