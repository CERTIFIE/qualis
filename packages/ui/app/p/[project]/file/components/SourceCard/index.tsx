import type { FileView } from "@/lib/file-view";
import type { SourceResult } from "@/lib/projects/source-reader";
import { CodeFrame } from "./components/CodeFrame";
import { CoverageNote } from "./components/CoverageNote";
import { SourceLegend } from "./components/SourceLegend";
import { SourceOrigin } from "./components/SourceOrigin";
import { SourceTable } from "./components/SourceTable";
import { SourceUnavailable } from "./components/SourceUnavailable";

/** The source of the file, or what is known without it. */
export function SourceCard({ view, source }: { view: FileView; source: SourceResult }) {
  if (!("text" in source)) {
    return <SourceUnavailable view={view} source={source} />;
  }

  return (
    <CodeFrame
      toolbar={{ issues: view.issues.length, duplications: view.duplications.length }}
      legend={<SourceLegend hasNewCode={view.isChanged} />}
      notes={
        <>
          <SourceOrigin source={source} />
          <CoverageNote view={view} />
        </>
      }
    >
      <SourceTable view={view} text={source.text} />
    </CodeFrame>
  );
}
