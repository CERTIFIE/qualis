import type { Report } from "@qualis/schema";
import { Chip } from "@/components/shared/Chip";
import { Clock, Folder, GitBranch, GitCommit, History } from "@/lib/icons";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

/** The facts under the name: the folder, how many analyses, and what the one shown analysed. */
export function ProjectChips({ project, analysis }: { project: ProjectView; analysis?: Report["analysis"] }) {
  const { t, format } = useI18n();
  const { branch, revision } = analysis?.vcs ?? {};

  return (
    <div className="mt-3.5 flex flex-wrap gap-1.5">
      <Chip title={t("projects.readFrom", { folder: `${project.folder}/.qualis` })}>
        <Folder aria-hidden />
        <code>{project.folder}</code>
      </Chip>
      <Chip>
        <History aria-hidden />
        {t("count.analyses", { count: project.analyses.length })}
      </Chip>
      {branch && (
        <Chip>
          <GitBranch aria-hidden />
          {branch}
        </Chip>
      )}
      {revision && (
        <Chip title={revision}>
          <GitCommit aria-hidden />
          <code>{revision.slice(0, 7)}</code>
        </Chip>
      )}
      {analysis && (
        <Chip>
          <Clock aria-hidden />
          {format.date(analysis.finishedAt)}
        </Chip>
      )}
    </div>
  );
}
