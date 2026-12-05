
import { Check, TriangleAlert } from "@/components/icons";
import { Note } from "@/components/common/Note";
import { fInt } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Where the source shown comes from, and coverage notes about the file. */
export function SourceNotes({ view }: { view: FileView }) {
  const { report, file, src } = view;

  return (
    <>
      {src.mode === "disk" && (
        <div className="px-3.5 pt-2.5">
          <Note icon={Check}>
            Read from <code>{src.path}</code> · unchanged since the analysis (sha256 matches the report).
          </Note>
        </div>
      )}
      {src.mode === "disk-unverified" && (
        <div className="px-3.5 pt-2.5">
          <Note>
            Read from <code>{src.path}</code>. The report has no checksum for this file, so changes since the analysis cannot be detected.
          </Note>
        </div>
      )}
      {src.mode === "changed" && (
        <div className="px-3.5 pt-2.5" role="status">
          <Note warn icon={TriangleAlert}>
            <b>This file changed since the analysis.</b> Showing the current version from <code>{src.path}</code>: its sha256 differs from the report, so lines, issues and coverage may not line up.
          </Note>
        </div>
      )}
      {src.mode === "embedded" && (
        <div className="px-3.5 pt-2.5">
          <Note>
            Source embedded in the report (<code>--include-sources</code>).
          </Note>
        </div>
      )}
      {file.coverage?.notInReports && (
        <div className="px-3.5 pt-2.5">
          <Note warn icon={TriangleAlert}>
            No coverage report mentions this file, so its {fInt(file.coverage.uncoveredLines.length)} executable lines count as <b>not covered</b> (<code>coverage.missingFiles: &quot;uncovered&quot;</code>).
          </Note>
        </div>
      )}
      {!file.coverage && report.coverageReports.length > 0 && (
        <div className="px-3.5 pt-2.5">
          <Note>
            This file is excluded from coverage (<code>coverage.exclude</code>).
          </Note>
        </div>
      )}
    </>
  );
}
