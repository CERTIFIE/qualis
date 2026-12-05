

import { CodeFrame } from "@/components/common/CodeFrame";
import type { FileView } from "@/lib/file-view";
import { SourceTable } from "./SourceTable";
import { CoverageLegend } from "./CoverageLegend";
import { SourceNotes } from "./SourceNotes";

/** The source of the file with its issues, coverage and duplications. */
export function SourceCard({ view }: { view: FileView }) {
  const { file, fileIssues, selected, target, issueHref, lineHref, dups, duplicated, sourceText } = view;

  return (
    <CodeFrame toolbar={{ issues: fileIssues.length, duplications: dups.length }} legend={<CoverageLegend view={view} />} notes={<SourceNotes view={view} />}>
      <SourceTable file={file} text={sourceText!} issues={fileIssues} selected={selected} target={target} issueHref={issueHref} lineHref={lineHref} duplicated={duplicated} />
    </CodeFrame>
  );
}
