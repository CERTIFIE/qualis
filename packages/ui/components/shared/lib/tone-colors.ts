import type { Delta } from "@/types/delta";

/** The colours of a change: for the better, for the worse or neither. */
export class ToneColors {
  static readonly TEXT: Readonly<Record<Delta["tone"], string>> = {
    good: "text-good",
    bad: "text-danger",
    flat: "text-faint",
  };
}
