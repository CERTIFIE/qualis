import { FileUpload, Folder } from "./icons";
import { fInt } from "@/lib/format";
import type { ProjectView } from "@/lib/store";

/** Where a project's analyses come from: its folder's .qualis, uploads, or both. */
export function SourceChips({ project }: { project: ProjectView }) {
  return (
    <>
      {project.folder ? (
        <span className="chip" title={`Analyses read from ${project.folder}/.qualis`}>
          <Folder aria-hidden />
          <code>{project.folder}</code>
        </span>
      ) : (
        <span className="chip">
          <FileUpload aria-hidden />
          Uploaded · {fInt(project.uploads)} {project.uploads === 1 ? "analysis" : "analyses"}
        </span>
      )}
      {project.folder && project.uploads > 0 && (
        <span className="chip">
          <FileUpload aria-hidden />+{fInt(project.uploads)} uploaded
        </span>
      )}
    </>
  );
}
