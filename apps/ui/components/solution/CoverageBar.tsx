import { useTranslations } from "next-intl";
import { fPct } from "@/lib/format";
import { type SolutionMetrics } from "@/lib/solutions";

/** Coverage weighted by lines to cover, with a red tick at the project with the lowest coverage. */
export function CoverageBar({ m }: { m: SolutionMetrics }) {
  if (m.coverage === null) {
    return null;
  }

  const low = m.lowestCoverage;
  const t = useTranslations("solution.coverageBar");

  return (
    <div className="meter" role="img" aria-label={low ? t("labelLowest", { coverage: fPct(m.coverage), name: low.name, lowest: fPct(low.coverage) }) : t("label", { coverage: fPct(m.coverage) })}>
      <div className="m-track">
        <i className="m-fill" style={{ width: `${Math.min(100, m.coverage)}%` }} />
        {low && <span className="m-mark lo" style={{ left: `${Math.min(100, low.coverage)}%` }} title={t("lowestTitle", { name: low.name })} />}
      </div>
      <div className="m-ends">
        <span>{t("weighted")}</span>
        {low && <span>{t("lowest", { value: fPct(low.coverage) })}</span>}
      </div>
    </div>
  );
}
