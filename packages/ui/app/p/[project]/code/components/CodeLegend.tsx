import { TriangleAlert } from "@/lib/icons";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** What the marks of the table mean. */
export function CodeLegend() {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap gap-3.5 border-t border-line px-4 py-2.5 text-xs text-faint">
      <span>
        <Rich message="code.legendNoCoverage" />
      </span>
      <span className="inline-flex items-center gap-1">
        <TriangleAlert aria-hidden className="size-3 text-warning" strokeWidth={1.75} />
        {t("code.legendNotInReports")}
      </span>
      <span>{t("code.legendMaintainability")}</span>
    </div>
  );
}
