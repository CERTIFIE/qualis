import { Fragment } from "react";
import type { FileView } from "@/lib/file-view";
import { SourceLines } from "@/components/source/lib/source-lines";
import { IssueBox } from "./components/IssueBox";
import { SourceRow } from "@/components/source/SourceRow";
import { useI18n } from "#i18n";

/** The source, line by line, with its issues between the lines. */
export function SourceTable({ view, text }: { view: FileView; text: string }) {
  const i18n = useI18n();

  return (
    <table>
      <tbody>
        {SourceLines.of(text, view, i18n).map((line) => (
          <Fragment key={line.number}>
            <SourceRow line={line} href={view.lineLink(line.number)} isTarget={line.number === view.target} />
            {line.issues.map((issue) => (
              <IssueBox
                key={issue.id}
                issue={issue}
                href={view.issueLink(issue)}
                isSelected={issue === view.selected}
              />
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
