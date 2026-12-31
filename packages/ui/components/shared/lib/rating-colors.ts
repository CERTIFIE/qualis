import type { Rating } from "@qualis/schema";

/** The colours of the A–E ratings. */
export class RatingColors {
  static readonly LETTERS: readonly Rating[] = ["A", "B", "C", "D", "E"];
  static readonly BACKGROUND: Readonly<Record<Rating, string>> = {
    A: "bg-(--r-a)",
    B: "bg-(--r-b)",
    C: "bg-(--r-c)",
    D: "bg-(--r-d)",
    E: "bg-(--r-e)",
  };
  /** The letter on its background. */
  static readonly BADGE: Readonly<Record<Rating | "none", string>> = {
    A: "bg-(--r-a) text-(--r-a-ink)",
    B: "bg-(--r-b) text-(--r-b-ink)",
    C: "bg-(--r-c) text-(--r-c-ink)",
    D: "bg-(--r-d) text-(--r-d-ink)",
    E: "bg-(--r-e) text-(--r-e-ink)",
    none: "border border-line bg-soft text-faint",
  };
}
