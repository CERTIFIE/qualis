import type { Rating } from "@qualis/schema";
import { cx } from "@/components/ui";

export function RatingBadge({ rating, size, label }: { rating: Rating | null | undefined; size?: "md" | "lg"; label?: string }) {
  if (!rating) {
    return <span className={cx("rt rt-none", size)} role="img" aria-label={label ? `${label}: no rating` : "No rating"}>–</span>;
  }

  return (
    <span className={cx(`rt rt-${rating}`, size)} role="img" aria-label={label ? `${label} rating ${rating}` : `Rating ${rating}`}>
      {rating}
    </span>
  );
}
