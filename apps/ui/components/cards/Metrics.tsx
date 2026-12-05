import { useTranslations } from "next-intl";
import type { Ratings } from "@qualis/schema";
import { Ring } from "@/components/common/Ring";
import { fInt, fPct } from "@/lib/format";
import { RatingCells } from "./RatingCells";

export function Metrics({ coverage, issues, duplication, ncloc, ratings, coverageLabel }: { coverage: number | null; issues: number; duplication: number | null; ncloc: number; ratings: Ratings; coverageLabel: string }) {
  const t = useTranslations("cards.metrics");

  return (
    <div className="pcard-mid">
      <Ring
        pct={coverage}
        size={72}
        stroke={5}
        small
        center={
          <>
            <b>{coverage === null ? "—" : `${coverage.toFixed(1)}%`}</b>
            <small>{t("coverage")}</small>
          </>
        }
        label={coverage === null ? t("noCoverage") : coverageLabel}
      />
      <div className="pcard-metrics">
        <div>
          <div className="l">{t("issues")}</div>
          <div className="v">{fInt(issues)}</div>
        </div>
        <div>
          <div className="l">{t("duplications")}</div>
          <div className="v">{fPct(duplication)}</div>
        </div>
        <div>
          <div className="l">{t("linesOfCode")}</div>
          <div className="v">{fInt(ncloc)}</div>
        </div>
        <div className="pm-ratings">
          <div className="l">{t("ratings")}</div>
          <RatingCells ratings={ratings} />
        </div>
      </div>
    </div>
  );
}
