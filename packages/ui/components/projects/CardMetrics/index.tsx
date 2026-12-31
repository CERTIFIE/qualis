import { Ring } from "@/components/shared/Ring";
import { CardValue } from "./lib/card-value";
import { CardMetric } from "./components/CardMetric";
import type { CardMetricsProps } from "./types/card-metrics-props";
import { RatingCells } from "./components/RatingCells";
import { useI18n } from "#i18n";

/** The numbers of a project or of a solution on its card. */
export function CardMetrics({ metrics, ratings, coverageLabel }: CardMetricsProps) {
  const { t, format } = useI18n();
  const { coverage, issues, duplication, ncloc } = metrics;

  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-5 px-5 pt-1 pb-[18px] phone:gap-4 phone:px-4 phone:pb-4">
      <Ring
        pct={coverage}
        size={72}
        stroke={5}
        small
        center={
          <>
            <b>{format.percent(coverage)}</b>
            <small>{t("coverage.short")}</small>
          </>
        }
        label={coverage === null ? t("coverage.noData") : coverageLabel}
      />
      <div className="grid grid-cols-[repeat(4,minmax(max-content,1fr))] gap-x-5 gap-y-3 phone:grid-cols-[repeat(2,minmax(max-content,1fr))]">
        <CardMetric label={t("term.issues")}>
          <div className={CardValue.LOOK}>{format.integer(issues)}</div>
        </CardMetric>
        <CardMetric label={t("term.duplications")}>
          <div className={CardValue.LOOK}>{format.percent(duplication)}</div>
        </CardMetric>
        <CardMetric label={t("term.linesOfCode")}>
          <div className={CardValue.LOOK}>{format.integer(ncloc)}</div>
        </CardMetric>
        <CardMetric label={t("term.ratings")} className="phone:col-span-full">
          <RatingCells ratings={ratings} />
        </CardMetric>
      </div>
    </div>
  );
}
