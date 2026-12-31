import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { Note } from "@/components/shared/Note";
import { RatingRow } from "@/components/overview/RatingRow";
import type { SolutionMetrics } from "@/types/solution-metrics";
import { SolutionSummary } from "@/lib/solution-summary";
import { useI18n } from "#i18n";

/** The worst rating of each kind, with the projects that have it. */
export function SolutionRatings({ metrics: { analysed, ratings, worstBy } }: { metrics: SolutionMetrics }) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader
        title={t("solution.ratings", { count: analysed })}
        docs={{ href: "/docs/ratings", label: t("help.ratings") }}
        subtitle={t("solution.ratingsSubtitle")}
      />
      {ratings ? (
        SolutionSummary.RATINGS.map((kind) => (
          <RatingRow key={kind} label={t(`rating.${kind}`)} rating={ratings[kind]} spokenLabel={t(`rating.${kind}`)}>
            {t("solution.worst", { projects: worstBy[kind].join(", ") })}
          </RatingRow>
        ))
      ) : (
        <Note>{t("solution.noAnalysis")}</Note>
      )}
    </Card>
  );
}
