import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { FolderOpen, TriangleAlert } from "@/lib/icons";
import { AnalyzeSnippet } from "@/components/AnalyzeSnippet";
import { Empty } from "@/components/shared/Empty";
import { Note } from "@/components/shared/Note";
import type { ProjectView } from "@/lib/projects/project-view";
import { ProjectHeader } from "./ProjectHeader";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

export function EmptyProject({ project }: { project: ProjectView }) {
  const { t } = useI18n();

  return (
    <>
      <ProjectHeader project={project} active="overview" />
      <PageWidth>
        <Card>
          <Empty icon={FolderOpen} title={t("projects.noAnalyses")}>
            <Rich message="projects.emptyHint" params={{ folder: `${project.folder}/.qualis` }} />
          </Empty>
          <div className="mx-auto grid max-w-[720px] gap-3 px-5 pb-6">
            {project.diagnostics.length > 0 && (
              <Note warn icon={TriangleAlert}>
                {project.diagnostics.map((d) => (
                  <span key={d.file} className="block">
                    <code>{d.file}</code> — {t(`report.${d.problem}`, { reason: d.reason })}
                  </span>
                ))}
              </Note>
            )}
            {project.folder && <AnalyzeSnippet />}
          </div>
        </Card>
      </PageWidth>
    </>
  );
}
