import { useTranslations } from "next-intl";
import { debtBandPosition } from "@/lib/derive";

export function DebtBands({ ratio }: { ratio: number }) {
  const t = useTranslations("overview.debt");
  const pos = debtBandPosition(ratio);

  return (
    <div className="relative mt-3.5" role="img" aria-label={t("bands", { ratio })}>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px]">
        {(["a", "b", "c", "d", "e"] as const).map((l) => (
          <i key={l} className="flex-1" style={{ background: `var(--r-${l})`, opacity: 0.85 }} />
        ))}
      </div>
      <span className="absolute -top-1 h-[18px] w-1 rounded-sm bg-fg" style={{ left: `calc(${pos}% - 2px)`, boxShadow: "0 0 0 2px #fff" }} />
      <div className="mt-1.5 flex text-[10.5px] text-faint">
        {["A ≤5%", "B ≤10%", "C ≤20%", "D ≤50%", "E"].map((l) => (
          <span key={l} className="mono flex-1 text-center">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}
