import { MeterLooks } from "@/components/shared/lib/meter-looks";
import { Geometry } from "@/lib/geometry";
import type { SolutionMetrics } from "@/types/solution-metrics";
import { useI18n } from "#i18n";

/** Coverage weighted by lines to cover, with a red tick at the project with the lowest coverage. */
export function CoverageBar({ coverage, lowest }: { coverage: number; lowest: SolutionMetrics["lowestCoverage"] }) {
  const { t, format } = useI18n();
  const spoken = lowest
    ? t("solution.spokenLowest", {
        coverage: format.percent(coverage),
        name: lowest.name,
        lowest: format.percent(lowest.coverage),
      })
    : t("solution.spokenCoverage", { coverage: format.percent(coverage) });

  return (
    <div className={MeterLooks.BOX}>
      <span className="sr-only">{spoken}</span>
      <div className={MeterLooks.TRACK} aria-hidden>
        <i className={MeterLooks.FILL} {...Geometry.of({ width: Geometry.percent(coverage) })} />
        {lowest && (
          <span
            className={`${MeterLooks.MARK} bg-danger`}
            {...Geometry.of({ left: Geometry.percent(lowest.coverage) })}
            title={t("solution.lowestName", { name: lowest.name })}
          />
        )}
      </div>
      <div className={MeterLooks.ENDS}>
        <span>{t("solution.weighted")}</span>
        {lowest && <span>{t("solution.lowest", { coverage: format.percent(lowest.coverage) })}</span>}
      </div>
    </div>
  );
}
