import { FileUpload } from "@/components/icons";
import { fInt } from "@/lib/format";
import { type ProjectView } from "@/lib/store";
import { FolderFoot } from "./FolderFoot";

export function SourceFoot({ p }: { p: ProjectView }) {
  return p.folder ? (
    <FolderFoot folder={p.folder} />
  ) : (
    <span>
      <FileUpload aria-hidden />
      {fInt(p.uploads)} uploaded {p.uploads === 1 ? "analysis" : "analyses"}
    </span>
  );
}
