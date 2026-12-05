import { useTranslations } from "next-intl";
import { fInt } from "@/lib/format";
import { type SolutionMetrics } from "@/lib/solutions";

/** Lines of code per project, largest first. */
export function ShareBar({ m }: { m: SolutionMetrics }) {
  const t = useTranslations("solution.shareBar");
  const top = m.shares[0];

  if (!top || !m.ncloc) {
    return null;
  }

  const opacity = [1, 0.72, 0.52, 0.38, 0.28, 0.2];

  return (
    <div className="meter" role="img" aria-label={t("label", { shares: m.shares.map((s) => `${s.name} ${fInt(s.ncloc)}`).join(", ") })}>
      <div className="m-track share">
        {m.shares.map((s, i) => (
          <i key={s.key} style={{ flex: `${Math.max(s.ncloc, 1)} 1 0`, opacity: opacity[Math.min(i, opacity.length - 1)] }} title={t("title", { name: s.name, lines: fInt(s.ncloc) })} />
        ))}
      </div>
      <div className="m-ends">
        <span>{t("largest", { name: top.name })}</span>
        <span>{Math.round((top.ncloc / m.ncloc) * 100)}%</span>
      </div>
    </div>
  );
}
