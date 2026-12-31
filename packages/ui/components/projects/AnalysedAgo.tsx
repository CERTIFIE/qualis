import { Clock } from "@/lib/icons";
import { useI18n } from "#i18n";

/** When the latest analysis finished, at the bottom of a card; null when there is none. */
export function AnalysedAgo({ date }: { date: string | null }) {
  const { t, format } = useI18n();

  return (
    <span className="inline-flex min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap" title={date ?? undefined}>
      <Clock aria-hidden />
      {date ? format.ago(date) : t("projects.never")}
    </span>
  );
}
