import type { ProjectView } from "@/lib/projects/project-view";
import { FilteredRows } from "./components/FilteredRows";
import { ProjectRow } from "./components/ProjectRow";
import { useI18n } from "#i18n";

/** Projects one per line, to compare them at a glance. */
export function ProjectTable({ title, projects }: { title: string; projects: ProjectView[] }) {
  const { t } = useI18n();

  return (
    <FilteredRows
      title={title}
      head={
        <tr>
          <th>
            <span className="sr-only">{t("favorites.favorite")}</span>
          </th>
          <th>{t("projects.project")}</th>
          <th>{t("projects.gate")}</th>
          <th>{t("term.ratings")}</th>
          <th className="text-right">{t("term.issues")}</th>
          <th className="text-right">{t("term.coverage")}</th>
          <th>{t("term.analysis")}</th>
        </tr>
      }
      rows={projects.map((project) => ({
        key: project.key,
        solution: project.solution?.id ?? null,
        isFailing: project.analyses[0]?.gate === "failed",
        row: <ProjectRow key={project.key} project={project} />,
      }))}
    />
  );
}
