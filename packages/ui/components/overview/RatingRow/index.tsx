import { RatingBadge } from "@/components/shared/RatingBadge";
import { RatingScale } from "@/components/shared/RatingScale";
import type { RatingRowProps } from "./types/rating-row-props";

export function RatingRow({ label, rating, spokenLabel, children }: RatingRowProps) {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3.5 border-b border-line px-4 py-3.5 phone:gap-2.5 phone:px-3.5 phone:py-3">
      <RatingBadge rating={rating} size="lg" label={spokenLabel} />
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        <div className="mt-px text-[12px] text-muted">{children}</div>
      </div>
      <RatingScale rating={rating} />
    </div>
  );
}
