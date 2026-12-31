import { useI18n } from "#i18n";

/** In the place of the chart, when there are not two points to join. */
export function NoTrend() {
  const { t } = useI18n();

  return (
    <p className="mt-2 grid h-14 place-items-center border-b border-line text-[12px] text-faint">
      {t("projects.noTrend")}
    </p>
  );
}
