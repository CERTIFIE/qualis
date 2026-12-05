import Link from "next/link";
import { CircleCheck, EyeOff } from "@/components/icons";
import { TYPE_ICON } from "@/components/ui";
import { Empty } from "@/components/common/Empty";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { InlineCode } from "@/components/common/InlineCode";
import { fDebt, fInt, fPct } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Shown when the source is not available: why, then the issues and coverage by line. */
export function NoSourceCard({ view }: { view: FileView }) {
  const { file, path, fileIssues, issueHref, cov, src } = view;

  return (
    <div className="card">
      <Empty icon={EyeOff} title="Source not available">
        {src.mode === "no-folder" ? (
          <>
            This project has no folder to read the file from and the report does not embed the source. Link the project folder (Project menu) or analyse with <code>--include-sources</code>.
          </>
        ) : src.mode === "missing" && src.reason === "too-large" ? (
          <>
            <code>{src.path}</code> is larger than 2 MB. Issues and coverage are listed by line below.
          </>
        ) : src.mode === "missing" && src.reason === "binary" ? (
          <>
            <code>{src.path}</code> is not a text file. Issues and coverage are listed by line below.
          </>
        ) : (
          <>
            <code>{src.mode === "missing" ? src.path : path}</code> is not in the project folder any more, and the report does not embed the source. Issues and coverage are listed by line below.
          </>
        )}
      </Empty>
      <div className="card-hd border-t border-line">
        <h2>Issues in this file</h2>
        <span className="text-faint">{fileIssues.length}</span>
      </div>
      {fileIssues.length ? (
        fileIssues.map((i) => {
          const Icon = TYPE_ICON[i.type];

          return (
            <div key={i.id} className="iss">
              <span className={`ic ty-${i.type}`}>
                <Icon aria-hidden strokeWidth={1.75} />
              </span>
              <Link className="msg" href={issueHref(i)} scroll={false}>
                <InlineCode text={i.message} />
              </Link>
              <div className="side">
                <SeverityBadge severity={i.severity} />
              </div>
              <div className="meta">
                <TypeBadge type={i.type} />
                <span className="mono">
                  Line {i.range.startLine}
                  {i.range.endLine !== i.range.startLine && `–${i.range.endLine}`}, col {i.range.startColumn}
                </span>
                <span className="mono">{i.ruleId}</span>
                <span>{fDebt(i.effortMinutes)}</span>
              </div>
            </div>
          );
        })
      ) : (
        <Empty icon={CircleCheck} title="No issues">This file has no issues.</Empty>
      )}
      {file.coverage && (
        <>
          <div className="card-hd border-t border-line">
            <h2>Coverage</h2>
            <span className="tabular">{fPct(cov)}</span>
          </div>
          <div className="card-bd text-[13px] text-muted">
            {fInt(file.coverage.coveredLines.length)} covered · {fInt(file.coverage.uncoveredLines.length)} not covered · {fInt(file.coverage.partialLines.length)} partially covered lines
            {file.coverage.notInReports && " · not in any coverage report"}.
          </div>
        </>
      )}
    </div>
  );
}
