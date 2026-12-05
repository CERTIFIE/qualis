import type { Rating } from "@qualis/schema";
import { useTranslations } from "next-intl";
import { cx } from "@/components/ui";

export function RatingBadge({ rating, size, label }: { rating: Rating | null | undefined; size?: "md" | "lg"; label?: string }) {
  const t = useTranslations("common.rating");

  if (!rating) {
    return <span className={cx("rt rt-none", size)} role="img" aria-label={label ? t("labelledNone", { label }) : t("none")}>–</span>;
  }

  return (
    <span className={cx(`rt rt-${rating}`, size)} role="img" aria-label={label ? t("labelled", { label, rating }) : t("plain", { rating })}>
      {rating}
    </span>
  );
}
