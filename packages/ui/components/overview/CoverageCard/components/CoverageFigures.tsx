import type { CoverageMeasures } from "@qualis/schema";
import { Ring } from "@/components/shared/Ring";
import { CoverageBar } from "@/components/overview/CoverageBar";
import { useI18n } from "#i18n";

/** The combined coverage as a ring, with its lines and branches. */
export function CoverageFigures({ measures }: { measures: CoverageMeasures }) {
  const { t, format } = useI18n();
  const { coveredLines, linesToCover, uncoveredLines, coveredConditions, conditionsToCover } = measures;

  return (
    <div className="flex items-center gap-6 phone:flex-col phone:items-start">
      <Ring
        pct={measures.coverage}
        center={
          <>
            <b>{format.percent(measures.coverage)}</b>
            <small>{t("coverage.combined")}</small>
          </>
        }
        label={t("coverage.value", { coverage: format.percent(measures.coverage) })}
      />
      <div className="grid w-full min-w-0 flex-1 gap-3.5">
        <CoverageBar
          label={t("metric.lineCoverage")}
          pct={measures.lineCoverage}
          detail={t("coverage.lines", { covered: coveredLines, count: linesToCover, uncovered: uncoveredLines })}
        />
        <CoverageBar
          label={t("metric.branchCoverage")}
          pct={measures.branchCoverage}
          detail={
            conditionsToCover
              ? t("coverage.conditions", { covered: coveredConditions, count: conditionsToCover })
              : t("coverage.noBranches")
          }
        />
      </div>
    </div>
  );
}
