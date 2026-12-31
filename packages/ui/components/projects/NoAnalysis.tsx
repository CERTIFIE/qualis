import { FolderOpen, TriangleAlert } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** Why the card of a project has no analysis: none was written, or none of its files can be read. */
export function NoAnalysis({ project }: { project: ProjectView }) {
  const { t } = useI18n();
  const unreadable = project.diagnostics.length;

  if (unreadable === 0) {
    return (
      <Empty icon={FolderOpen} title={t("projects.noAnalyses")}>
        <Rich message="projects.noReport" params={{ folder: `${project.folder}/.qualis` }} />
      </Empty>
    );
  }

  return (
    <Empty icon={TriangleAlert} title={t("projects.unreadable")}>
      <Rich message="projects.unreadableHint" params={{ count: unreadable, folder: `${project.folder}/.qualis` }} />
    </Empty>
  );
}
