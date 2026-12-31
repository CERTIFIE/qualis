import { useI18n } from "#i18n";

/** How many values of a facet are left out; nothing when all are there. */
export function MoreValues({ count }: { count: number }) {
  const { t } = useI18n();

  return count > 0 ? <div className="py-1 text-xs text-faint">{t("issues.moreValues", { count })}</div> : null;
}
