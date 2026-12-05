import type { Ratings } from "@qualis/schema";
import { RatingBadge } from "@/components/common/RatingBadge";

/** The three ratings with their short names; the badge carries the full name for screen readers. */
export function RatingCells({ ratings }: { ratings: Ratings }) {
  return (
    <div className="v prt">
      {(
        [
          ["Rel", "Reliability", ratings.reliability],
          ["Sec", "Security", ratings.security],
          ["Maint", "Maintainability", ratings.maintainability],
        ] as const
      ).map(([short, long, r]) => (
        <span key={short} title={`${long} rating ${r}`}>
          <RatingBadge rating={r} label={long} />
          <small aria-hidden>{short}</small>
        </span>
      ))}
    </div>
  );
}
