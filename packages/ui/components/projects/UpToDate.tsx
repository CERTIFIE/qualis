import { useI18n } from "#i18n";

/** Says that the latest analysis is of the newest commit of its branch. */
export function UpToDate() {
  const { t } = useI18n();

  return (
    <span className="ml-auto inline-flex min-w-0 flex-none items-center gap-1.5 font-mono text-[10.5px] whitespace-nowrap text-good">
      {t("stale.upToDate")}
    </span>
  );
}
