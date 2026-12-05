import { useTranslations } from "next-intl";
import { rich } from "@/i18n/rich";
import { Check, TriangleAlert } from "@/components/icons";
import { Note } from "@/components/common/Note";
import { fInt } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Where the source shown comes from, and coverage notes about the file. */
export function SourceNotes({ view }: { view: FileView }) {
  const t = useTranslations("file.notes");
  const { report, file, src } = view;

  return (
    <>
      {src.mode === "disk" && (
        <div className="px-3.5 pt-2.5">
          <Note icon={Check}>
            {t.rich("disk", { path: src.path, ...rich })}
          </Note>
        </div>
      )}
      {src.mode === "disk-unverified" && (
        <div className="px-3.5 pt-2.5">
          <Note>
            {t.rich("unverified", { path: src.path, ...rich })}
          </Note>
        </div>
      )}
      {src.mode === "changed" && (
        <div className="px-3.5 pt-2.5" role="status">
          <Note warn icon={TriangleAlert}>
            {t.rich("changed", { path: src.path, ...rich })}
          </Note>
        </div>
      )}
      {src.mode === "embedded" && (
        <div className="px-3.5 pt-2.5">
          <Note>
            {t.rich("embedded", rich)}
          </Note>
        </div>
      )}
      {file.coverage?.notInReports && (
        <div className="px-3.5 pt-2.5">
          <Note warn icon={TriangleAlert}>
            {t.rich("notInReports", { lines: fInt(file.coverage.uncoveredLines.length), ...rich })}
          </Note>
        </div>
      )}
      {!file.coverage && report.coverageReports.length > 0 && (
        <div className="px-3.5 pt-2.5">
          <Note>
            {t.rich("excluded", rich)}
          </Note>
        </div>
      )}
    </>
  );
}
