import { TriangleAlert } from "@/lib/icons";
import { Note } from "@/components/shared/Note";
import type { FileView } from "@/lib/file-view";
import { Rich } from "@/components/shared/Rich";

/** Why the coverage of the file is zero, or is not there; nothing when the reports have it. */
export function CoverageNote({ view: { file, report } }: { view: FileView }) {
  const { coverage } = file;

  if (!coverage && report.coverageReports.length > 0) {
    return (
      <div className="px-3.5 pt-2.5">
        <Note>
          <Rich message="file.excluded" />
        </Note>
      </div>
    );
  }

  if (!coverage?.notInReports) {
    return null;
  }

  return (
    <div className="px-3.5 pt-2.5">
      <Note warn icon={TriangleAlert}>
        <Rich message="file.notInAnyReport" params={{ count: coverage.uncoveredLines.length }} />
      </Note>
    </div>
  );
}
