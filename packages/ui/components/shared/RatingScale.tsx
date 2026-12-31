import type { Rating } from "@qualis/schema";
import { ClassNames } from "@/lib/class-names";
import { RatingColors } from "./lib/rating-colors";

/** Position on the A..E scale, a second encoding next to the letter. */
export function RatingScale({ rating }: { rating: Rating }) {
  return (
    <span aria-hidden>
      <span className="inline-flex items-end gap-0.5">
        {RatingColors.LETTERS.map((l) => (
          <i
            key={l}
            className={ClassNames.join(
              "block w-3.5",
              ...(l === rating ? ["h-2", RatingColors.BACKGROUND[l]] : ["h-1 bg-line"]),
            )}
          />
        ))}
      </span>
      <span className="mt-[3px] flex gap-0.5 font-mono text-[9.5px] text-faint">
        {RatingColors.LETTERS.map((l) => (
          <span key={l} className="w-3.5 text-center">
            {l}
          </span>
        ))}
      </span>
    </span>
  );
}
