import { MeterLooks } from "@/components/shared/lib/meter-looks";
import { Geometry } from "@/lib/geometry";
import type { SolutionMetrics } from "@/types/solution-metrics";
import { useI18n } from "#i18n";

/** From the largest project down; the last one is for all the others. */
const SHADES = ["opacity-100", "opacity-72", "opacity-52", "opacity-38", "opacity-28", "opacity-20"] as const;

/** Lines of code per project, largest first; nothing without lines. */
export function ShareBar({ shares, total }: { shares: SolutionMetrics["shares"]; total: number }) {
  const { t, format } = useI18n();
  const [largest] = shares;

  if (!largest || !total) {
    return null;
  }

  const spoken = shares.map(({ name, ncloc }) => `${name} ${format.integer(ncloc)}`).join(", ");

  return (
    <div className={MeterLooks.BOX}>
      <span className="sr-only">{t("solution.spokenShares", { shares: spoken })}</span>
      <div className="relative flex h-2 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
        {shares.map(({ key, name, ncloc }, i) => (
          <i
            key={key}
            className={`block h-full min-w-[3px] rounded-xs bg-accent ${SHADES[i] ?? SHADES.at(-1)}`}
            {...Geometry.of({ flex: `${Math.max(ncloc, 1)} 1 0` })}
            title={t("solution.share", { name, count: ncloc })}
          />
        ))}
      </div>
      <div className={MeterLooks.ENDS}>
        <span>{t("solution.largest", { name: largest.name })}</span>
        <span>{format.percent((largest.ncloc / total) * 100, 0)}</span>
      </div>
    </div>
  );
}
