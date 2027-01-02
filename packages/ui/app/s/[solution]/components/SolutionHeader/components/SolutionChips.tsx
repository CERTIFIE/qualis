import { Chip } from "@/components/shared/Chip";
import { TagChips } from "@/components/shared/TagChips";
import { Clock, Folder, History, Layers } from "@/lib/icons";
import type { SolutionMetrics } from "@/types/solution-metrics";
import { useI18n } from "#i18n";

/** The facts under the name: the folder, how many projects and analyses, and the latest one. */
export function SolutionChips({ folder, metrics }: { folder: string; metrics: SolutionMetrics }) {
  const { t, format } = useI18n();

  return (
    <div className="mt-3.5 flex flex-wrap gap-1.5">
      <TagChips tags={metrics.tags} />
      <Chip title={t("solution.foundUnder", { folder })}>
        <Folder aria-hidden />
        <code>{folder}</code>
      </Chip>
      <Chip>
        <Layers aria-hidden />
        {t("count.projects", { count: metrics.projects })}
      </Chip>
      <Chip>
        <History aria-hidden />
        {t("count.analyses", { count: metrics.analyses })}
      </Chip>
      {metrics.latest && (
        <Chip>
          <Clock aria-hidden />
          {t("solution.latest", { date: format.date(metrics.latest) })}
        </Chip>
      )}
    </div>
  );
}
