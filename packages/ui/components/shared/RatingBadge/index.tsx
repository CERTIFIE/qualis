import type { Rating } from "@qualis/schema";
import { ClassNames } from "@/lib/class-names";
import { RatingColors } from "../lib/rating-colors";
import type { RatingBadgeProps } from "./types/rating-badge-props";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

const SIZES = {
  sm: "size-[22px] rounded-sm text-[12px]",
  md: "size-7 rounded-md text-[14px]",
  lg: "size-11 rounded-lg text-[22px]",
} as const;

/** What a screen reader says: "Security rating A", or that there is none. */
function spoken(rating: Rating | null | undefined, label: string | undefined, { t }: I18n): string {
  if (rating) {
    return label ? t("rating.named", { name: label, rating }) : t("rating.alone", { rating });
  }

  return label ? t("rating.namedNone", { name: label }) : t("rating.none");
}

export function RatingBadge({ rating, size = "sm", label }: RatingBadgeProps) {
  const i18n = useI18n();

  return (
    <span
      className={ClassNames.join(
        "inline-grid flex-none place-items-center font-mono leading-none font-semibold",
        SIZES[size],
        RatingColors.BADGE[rating ?? "none"],
      )}
    >
      <span aria-hidden>{rating ?? "–"}</span>
      <span className="sr-only">{spoken(rating, label, i18n)}</span>
    </span>
  );
}
