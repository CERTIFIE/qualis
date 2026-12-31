import { TriangleAlert } from "@/lib/icons";
import { Badge } from "@/components/shared/Badge";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

/** The report files that cannot be read, and why; nothing when there is none. */
export function ReadingProblems({ projects }: { projects: ProjectView[] }) {
  const { t } = useI18n();
  const problems = projects.flatMap((p) => p.diagnostics.map((d) => ({ ...d, project: p.name })));

  if (!problems.length) {
    return null;
  }

  return (
    <details className="mt-3.5">
      <summary className="inline-flex cursor-pointer items-center gap-2">
        <Badge tone="warn">
          <TriangleAlert aria-hidden />
          {t("count.problems", { count: problems.length })}
        </Badge>
        <span className="text-xs text-faint">{t("projects.unreadableFiles")}</span>
      </summary>
      <ul className="mt-2 grid gap-1 text-xs text-muted">
        {problems.map((d) => (
          <li key={d.file}>
            <b className="font-medium text-fg">{d.project}</b> · <code>{d.file}</code> —{" "}
            {t(`report.${d.problem}`, { reason: d.reason })}
          </li>
        ))}
      </ul>
    </details>
  );
}
