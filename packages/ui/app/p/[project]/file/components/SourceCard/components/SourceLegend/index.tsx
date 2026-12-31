import { LegendEntry } from "./components/LegendEntry";
import { useI18n } from "#i18n";

/** What the colours of the gutters mean. */
export function SourceLegend({ hasNewCode }: { hasNewCode: boolean }) {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
      <LegendEntry color="bg-(--cov-ok)">{t("source.covered")}</LegendEntry>
      <LegendEntry color="bg-(--cov-no)">{t("source.notCovered")}</LegendEntry>
      <LegendEntry color="bg-[repeating-linear-gradient(180deg,var(--cov-part)_0_4px,transparent_4px_6px)]">
        {t("source.partial")}
      </LegendEntry>
      <LegendEntry color="bg-(--dup)">{t("source.duplicated")}</LegendEntry>
      {hasNewCode && <LegendEntry color="bg-(--accent)">{t("term.newCode")}</LegendEntry>}
    </div>
  );
}
