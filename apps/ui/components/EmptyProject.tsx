import { useTranslations } from "next-intl";
import { FolderOpen, TriangleAlert } from "./icons";
import { AnalyzeSnippet } from "./AnalyzeSnippet";
import { ProjectHeader } from "./ProjectHeader";
import { Empty } from "@/components/common/Empty";
import { Note } from "@/components/common/Note";
import { rich } from "@/i18n/rich";
import type { ProjectView } from "@/lib/store";
import { translateMessage } from "@/i18n/server-message";

export function EmptyProject({ project }: { project: ProjectView }) {
  const t = useTranslations("emptyProject");
  const ts = useTranslations("server");

  return (
    <>
      <ProjectHeader project={project} active="overview" />
      <div className="wrap">
        <div className="card">
          {project.folder ? (
            <Empty icon={FolderOpen} title={t("folderTitle")}>
              {t.rich("folder", { folder: project.folder, ...rich })}
            </Empty>
          ) : (
            <Empty icon={FolderOpen} title={t("uploadedTitle")}>
              {t.rich("uploaded", rich)}
            </Empty>
          )}
          <div className="mx-auto grid max-w-[720px] gap-3 px-5 pb-6">
            {project.diagnostics.length > 0 && (
              <Note warn icon={TriangleAlert}>
                {project.diagnostics.map((d) => (
                  <span key={d.file} className="block">
                    <code>{d.file}</code> — {translateMessage(ts, d.message)}
                  </span>
                ))}
              </Note>
            )}
            {project.folder && <AnalyzeSnippet />}
          </div>
        </div>
      </div>
    </>
  );
}
