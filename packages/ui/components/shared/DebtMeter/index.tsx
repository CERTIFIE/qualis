import type { Rating } from "@qualis/schema";
import { ClassNames } from "@/lib/class-names";
import { Geometry } from "@/lib/geometry";
import { MeterLooks } from "../lib/meter-looks";
import { DebtBands } from "./lib/debt-bands";
import { RatingColors } from "../lib/rating-colors";
import { useI18n } from "#i18n";

/** The debt ratio on the A–E maintainability bands: a dark marker shows the current ratio, letters below name them. */
export function DebtMeter({ ratio, rating }: { ratio: number; rating: Rating }) {
  const { t, format } = useI18n();
  const bands = DebtBands.ALL.map((b) =>
    b.limit === null
      ? t("debt.above", { rating: b.letter, limit: format.plainPercent(DebtBands.HIGHEST_LIMIT) })
      : t("debt.upTo", { rating: b.letter, limit: format.plainPercent(b.limit) }),
  ).join(", ");

  return (
    <div className={MeterLooks.BOX}>
      <span className="sr-only">{t("debt.spoken", { ratio: format.percent(ratio, 2), rating, bands })}</span>
      <div className="relative h-2 rounded-sm" aria-hidden>
        {DebtBands.ALL.map(({ letter, from, to }) => (
          <i
            key={letter}
            className={`absolute inset-y-0 opacity-45 first:rounded-l-sm nth-last-2:rounded-r-sm ${RatingColors.BACKGROUND[letter]}`}
            {...Geometry.of({ left: `${from}%`, width: `${to - from}%` })}
          />
        ))}
        <span className={`${MeterLooks.MARK} bg-fg`} {...Geometry.of({ left: `${DebtBands.position(ratio)}%` })} />
      </div>
      <div className="relative mt-1.5 h-3.5 font-mono text-[11px] text-faint">
        {DebtBands.ALL.map(({ letter, from, to }) => (
          <span
            key={letter}
            className={ClassNames.join(
              "absolute top-0 transform-[translateX(-50%)]",
              letter === rating && "font-medium text-fg",
            )}
            {...Geometry.of({ left: `${(from + to) / 2}%` })}
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}
