import type { FileReport, Issue } from "@qualis/schema";
import { SourceExcerpt } from "@/components/source/SourceExcerpt";
import { Note } from "@/components/shared/Note";
import { FileView } from "@/lib/file-view";
import { TriangleAlert } from "@/lib/icons";
import { SourceReader } from "@/lib/projects/source-reader";
import type { LoadedProject } from "@/types/loaded-project";
import { Rich } from "@/components/shared/Rich";

/** The lines an issue is about; nothing when the source cannot be shown, which the page of the file explains. */
export async function IssueCode({ loaded, issue, file }: { loaded: LoadedProject; issue: Issue; file: FileReport }) {
  const source = await SourceReader.read(file, loaded.project.folder);

  if (!("text" in source)) {
    return null;
  }

  return (
    <div className="mt-3 grid gap-2">
      {source.mode === "changed" && (
        <Note warn icon={TriangleAlert}>
          <Rich message="issue.fileChanged" />
        </Note>
      )}
      <SourceExcerpt
        view={new FileView(loaded, file, { from: "issues" })}
        text={source.text}
        from={issue.range.startLine}
        to={issue.range.endLine}
      />
    </div>
  );
}
