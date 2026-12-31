import type { Rating } from "@qualis/schema";
import type { ReactNode } from "react";

/** Props of RatingRow. */
export interface RatingRowProps {
  label: string;
  rating: Rating;
  /** Said with the rating by a screen reader, when the row alone does not make it clear. */
  spokenLabel?: string;
  /** What the rating comes from. */
  children: ReactNode;
}
