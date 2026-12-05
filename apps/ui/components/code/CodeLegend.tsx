import { useTranslations } from "next-intl";
import { TriangleAlert } from "@/components/icons";
import { rich } from "@/i18n/rich";

/** What the dash, the warning sign and Min. MI mean in the code table. */
export function CodeLegend() {
  const t = useTranslations("code.legend");

  return (
    <div className="flex flex-wrap gap-3.5 border-t border-line px-4 py-2.5 text-xs text-faint">
      <span>{t.rich("dash", rich)}</span>
      <span className="inline-flex items-center gap-1">
        <TriangleAlert aria-hidden className="size-3 text-warning" strokeWidth={1.75} />
        {t("notInReports")}
      </span>
      <span>{t("mi")}</span>
    </div>
  );
}
