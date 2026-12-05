import { useTranslations } from "next-intl";
import { TriangleAlert } from "@/components/icons";
import { fPct } from "@/lib/format";

export function CoverageCell({ pct, notInReports, excluded }: { pct: number | null; notInReports?: boolean; excluded?: boolean }) {
  const t = useTranslations("code.coverageCell");

  if (excluded) {
    return <span className="text-faint" title={t("excluded")}>—</span>;
  }

  if (pct === null) {
    return <span className="text-faint">—</span>;
  }

  const color = pct >= 80 ? "var(--cov-ok)" : pct >= 50 ? "var(--cov-part)" : "var(--cov-no)";

  return (
    <>
      <span className="tabular">{fPct(pct)}</span>
      {notInReports && <TriangleAlert aria-label={t("notInReports")} className="ml-1 inline size-3 text-warning" strokeWidth={1.75} />}
      <span className="minibar">
        <i style={{ width: `${pct}%`, background: color }} />
      </span>
    </>
  );
}
