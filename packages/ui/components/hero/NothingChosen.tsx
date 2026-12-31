import { MousePointerClick } from "@/lib/icons";
import { useI18n } from "#i18n";

/** In the place of the details, until an issue is chosen. */
export function NothingChosen() {
  const { t } = useI18n();

  return (
    <div className="sticky top-[72px] grid min-h-[320px] place-items-center rounded-card border border-dashed border-line-strong p-8 text-center laptop:hidden">
      <div className="max-w-[320px]">
        <span className="mx-auto grid size-11 place-items-center rounded-full border border-line bg-bg text-faint">
          <MousePointerClick aria-hidden className="size-5" strokeWidth={1.75} />
        </span>
        <h2 className="mt-4 mb-1.5 text-[15px] font-semibold">{t("issue.select")}</h2>
        <p className="text-[13.5px] text-muted">{t("issue.listStays")}</p>
      </div>
    </div>
  );
}
