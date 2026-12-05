import { useTranslations } from "next-intl";
import { CardHeader } from "@/components/common/CardHeader";
import { Note } from "@/components/common/Note";
import { RatingBadge } from "@/components/common/RatingBadge";
import { RatingScale } from "@/components/common/RatingScale";
import { RATING_KEYS, type SolutionMetrics } from "@/lib/solutions";

/** The worst rating of each kind among the projects of a solution, and which projects have it. */
export function SolutionRatingsCard({ m }: { m: SolutionMetrics }) {
  const t = useTranslations("solution.ratings");

  return (
    <div className="card">
      <CardHeader title={t("title", { count: m.analysed })} docs={{ href: "/docs/ratings", label: t("docs") }} subtitle={t("subtitle")} />
      {m.ratings ? (
        RATING_KEYS.map((k) => (
          <div key={k} className="rrow">
            <RatingBadge rating={m.ratings![k]} size="lg" label={t(k)} />
            <div className="min-w-0">
              <div className="lbl">{t(k)}</div>
              <div className="d">{t("worst", { projects: m.worstBy[k].join(", ") })}</div>
            </div>
            <RatingScale rating={m.ratings![k]} />
          </div>
        ))
      ) : (
        <Note>{t("none")}</Note>
      )}
    </div>
  );
}
