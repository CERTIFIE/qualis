import type { Ratings } from "@qualis/schema";
import { RatingBadge } from "@/components/shared/RatingBadge";
import { CardValue } from "../lib/card-value";
import { useI18n } from "#i18n";

/** The three ratings with their short names; the badge carries the full name for screen readers. */
export function RatingCells({ ratings }: { ratings: Ratings }) {
  const { t } = useI18n();
  const cells = ["reliability", "security", "maintainability"] as const;

  return (
    <div className={`${CardValue.LOOK} flex h-6 items-center gap-2.5`}>
      {cells.map((kind) => (
        <span
          key={kind}
          className="inline-flex items-center gap-[5px]"
          title={t("rating.named", { name: t(`rating.${kind}`), rating: ratings[kind] })}
        >
          <RatingBadge rating={ratings[kind]} label={t(`rating.${kind}`)} />
          <small className="font-mono text-[10.5px] tracking-[0.02em] text-muted" aria-hidden>
            {t(`rating.short.${kind}`)}
          </small>
        </span>
      ))}
    </div>
  );
}
