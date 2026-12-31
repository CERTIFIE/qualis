import type { Rating } from "@qualis/schema";

/** Props of RatingBadge. */
export interface RatingBadgeProps {
  rating: Rating | null | undefined;
  size?: "sm" | "md" | "lg";
  /** What is rated, for screen readers. */
  label?: string;
}
