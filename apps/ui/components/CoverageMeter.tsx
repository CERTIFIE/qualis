import { useTranslations } from "next-intl";
import { fPct } from "@/lib/format";

/** Coverage as a progress bar, with a tick at the quality-gate target when the gate has a coverage condition. */
export function CoverageMeter({ coverage, line, branch, target }: { coverage: number; line: number | null; branch: number | null; target: number | null }) {
  const t = useTranslations("meters.coverage");
  const label = target !== null ? t("labelTarget", { coverage: fPct(coverage), target }) : t("label", { coverage: fPct(coverage) });

  return (
    <div className="meter" role="img" aria-label={label}>
      <div className="m-track">
        <i className="m-fill" style={{ width: `${Math.min(100, Math.max(0, coverage))}%` }} />
        {target !== null && <span className="m-mark" style={{ left: `${Math.min(100, Math.max(0, target))}%` }} />}
      </div>
      <div className="m-ends">
        <span>{t("lines", { value: fPct(line) })}</span>
        <span>{target !== null ? t("gate", { target }) : branch !== null ? t("branch", { value: fPct(branch) }) : ""}</span>
      </div>
    </div>
  );
}
