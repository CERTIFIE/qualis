import { RatingColors } from "@/components/shared/lib/rating-colors";
import { Geometry } from "@/lib/geometry";
import { RatingBands } from "@/lib/rating-bands";
import { useI18n } from "#i18n";

/** The highest debt ratio of each rating but the last. */
const LIMITS = { A: 5, B: 10, C: 20, D: 50, E: null } as const;

/** The debt ratio on five equally wide bands, one per rating, with the limits below. */
export function DebtScale({ ratio }: { ratio: number }) {
  const { t, format } = useI18n();

  return (
    <div className="relative mt-3.5">
      <span className="sr-only">{t("debt.onBands", { ratio: format.percent(ratio, 2) })}</span>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px]" aria-hidden>
        {RatingColors.LETTERS.map((rating) => (
          <i key={rating} className={`flex-1 opacity-85 ${RatingColors.BACKGROUND[rating]}`} />
        ))}
      </div>
      <span
        className="absolute -top-1 h-[18px] w-1 rounded-sm bg-fg shadow-[0_0_0_2px_var(--bg)]"
        {...Geometry.of({ left: `calc(${RatingBands.debtBandPosition(ratio)}% - 2px)` })}
      />
      <div className="mt-1.5 flex text-[10.5px] text-faint">
        {RatingColors.LETTERS.map((rating) => (
          <span key={rating} className="font-mono no-ligatures flex-1 text-center">
            {LIMITS[rating] === null ? rating : `${rating} ≤${format.plainPercent(LIMITS[rating])}`}
          </span>
        ))}
      </div>
    </div>
  );
}
