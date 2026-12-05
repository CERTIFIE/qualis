import { useTranslations } from "next-intl";
import type { Ratings } from "@qualis/schema";
import { RatingBadge } from "@/components/common/RatingBadge";

/** The three ratings with their short names; the badge carries the full name for screen readers. */
export function RatingCells({ ratings }: { ratings: Ratings }) {
  const t = useTranslations("cards.ratings");

  return (
    <div className="v prt">
      {(["reliability", "security", "maintainability"] as const).map((key) => (
        <span key={key} title={t("title", { name: t(`${key}.long`), rating: ratings[key] ?? "–" })}>
          <RatingBadge rating={ratings[key]} label={t(`${key}.long`)} />
          <small aria-hidden>{t(`${key}.short`)}</small>
        </span>
      ))}
    </div>
  );
}
