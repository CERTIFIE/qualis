import { CardGrid } from "@/components/shared/CardGrid";
import { Bug, Code, Hourglass, Target } from "@/lib/icons";
import { DebtMeter } from "@/components/shared/DebtMeter";
import { PercentFigure } from "@/components/shared/PercentFigure";
import { Tile } from "@/components/shared/Tile";
import { RatingBands } from "@/lib/rating-bands";
import type { SolutionMetrics } from "@/types/solution-metrics";
import { CoverageBar } from "./components/CoverageBar";
import { ShareBar } from "./components/ShareBar";
import { useI18n } from "#i18n";

/** The measures of the projects put together. */
export function SolutionTiles({ metrics }: { metrics: SolutionMetrics }) {
  const { t, format } = useI18n();
  const { coverage, debtRatio, lowestCoverage, trend } = metrics;
  const projects = t("count.projects", { count: metrics.analysed });

  return (
    <CardGrid columns="4">
      <Tile
        icon={Bug}
        label={t("term.issues")}
        value={format.integer(metrics.issues)}
        sub={t("solution.sumOf", { count: metrics.analysed })}
        trend={trend ?? undefined}
        better="lower"
      />
      <Tile
        icon={Hourglass}
        label={t("term.technicalDebt")}
        value={format.debt(metrics.debtMinutes)}
        sub={
          debtRatio === null
            ? t("solution.noAnalysisShort")
            : t("solution.debtRatio", { ratio: format.percent(debtRatio, 2) })
        }
        visual={debtRatio !== null && <DebtMeter ratio={debtRatio} rating={RatingBands.ofDebtRatio(debtRatio)} />}
      />
      <Tile
        icon={Target}
        label={t("term.coverage")}
        value={coverage === null ? "—" : <PercentFigure value={coverage} />}
        sub={lowestCoverage ? t("solution.lowestProject", { name: lowestCoverage.name }) : t("solution.noCoverage")}
        visual={coverage !== null && <CoverageBar coverage={coverage} lowest={lowestCoverage} />}
      />
      <Tile
        icon={Code}
        label={t("term.linesOfCode")}
        value={format.integer(metrics.ncloc)}
        sub={projects}
        visual={metrics.shares.length > 0 && <ShareBar shares={metrics.shares} total={metrics.ncloc} />}
      />
    </CardGrid>
  );
}
