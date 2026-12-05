import { useTranslations } from "next-intl";
import { Bug, Code, Hourglass, Target } from "@/components/icons";
import { DebtMeter } from "@/components/DebtMeter";
import { Tile } from "@/components/common/Tile";
import { fDebt, fInt, fPct } from "@/lib/format";
import { ratingOfDebtRatio, type SolutionMetrics } from "@/lib/solutions";
import { CoverageBar } from "./CoverageBar";
import { ShareBar } from "./ShareBar";

/** The four tiles of a solution: issues, debt, coverage and size, combined over its projects. */
export function SolutionTiles({ m }: { m: SolutionMetrics }) {
  const t = useTranslations("solution.tiles");

  return (
    <div className="cards g4">
      <Tile icon={Bug} label={t("issues")} value={fInt(m.issues)} sub={t("sumOf", { count: m.analysed })} {...(m.trend ? { trend: m.trend, better: "lower" as const } : {})} />
      <Tile
        icon={Hourglass}
        label={t("debt")}
        value={fDebt(m.debtMinutes)}
        sub={m.debtRatio === null ? t("noAnalysis") : t("debtRatio", { ratio: fPct(m.debtRatio, 2) })}
        {...(m.debtRatio !== null ? { visual: <DebtMeter ratio={m.debtRatio} rating={ratingOfDebtRatio(m.debtRatio)} /> } : {})}
      />
      <Tile
        icon={Target}
        label={t("coverage")}
        value={
          m.coverage === null ? (
            "—"
          ) : (
            <>
              {m.coverage.toFixed(1)}
              <small>%</small>
            </>
          )
        }
        sub={m.lowestCoverage ? t("lowest", { name: m.lowestCoverage.name }) : t("noCoverage")}
        {...(m.coverage !== null ? { visual: <CoverageBar m={m} /> } : {})}
      />
      <Tile icon={Code} label={t("linesOfCode")} value={fInt(m.ncloc)} sub={t("projects", { count: m.analysed })} {...(m.shares.length ? { visual: <ShareBar m={m} /> } : {})} />
    </div>
  );
}
