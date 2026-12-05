import { useTranslations } from "next-intl";
import { FileUpload, Folder } from "./icons";
import { fInt } from "@/lib/format";
import type { ProjectView } from "@/lib/store";

/** Where a project's analyses come from: its folder's .qualis, uploads, or both. */
export function SourceChips({ project }: { project: ProjectView }) {
  const t = useTranslations("project.sources");

  return (
    <>
      {project.folder ? (
        <span className="chip" title={t("readFrom", { folder: project.folder })}>
          <Folder aria-hidden />
          <code>{project.folder}</code>
        </span>
      ) : (
        <span className="chip">
          <FileUpload aria-hidden />
          {t("uploaded", { count: project.uploads, value: fInt(project.uploads) })}
        </span>
      )}
      {project.folder && project.uploads > 0 && (
        <span className="chip">
          <FileUpload aria-hidden />{t("plusUploaded", { value: fInt(project.uploads) })}
        </span>
      )}
    </>
  );
}
