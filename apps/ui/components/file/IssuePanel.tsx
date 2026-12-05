import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock } from "@/components/icons";
import { CodeExamples } from "@/components/CodeExamples";
import { References } from "@/components/References";
import { Note } from "@/components/common/Note";
import { RichText } from "@/components/common/RichText";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { InlineCode } from "@/components/common/InlineCode";
import { fDebt } from "@/lib/format";
import type { FileView } from "@/lib/file-view";
import { projectHref } from "@/lib/project";
import { TYPE_LABEL } from "@/lib/vocab";

/** Side panel of the selected issue: navigation, details and its rule. */
export function IssuePanel({ view }: { view: FileView }) {
  const { slug, analysisParam, fileIssues, selected, index, rule, issueHref } = view;

  if (!selected) {
    return null;
  }

  return (
    <aside className="card panel" aria-label="Issue details">
      <div className="panel-sec">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <TypeBadge type={selected.type} />
            <span className="eyebrow m-0">{TYPE_LABEL[selected.type].characteristic}</span>
          </span>
          <span className="flex gap-1">
            {index > 0 ? (
              <Link className="btn sm" href={issueHref(fileIssues[index - 1]!)} aria-label="Previous issue" scroll={false}>
                <ChevronLeft aria-hidden />
              </Link>
            ) : (
              <span className="btn sm" aria-disabled="true">
                <ChevronLeft aria-hidden />
              </span>
            )}
            {index < fileIssues.length - 1 ? (
              <Link className="btn sm" href={issueHref(fileIssues[index + 1]!)} aria-label="Next issue" scroll={false}>
                <ChevronRight aria-hidden />
              </Link>
            ) : (
              <span className="btn sm" aria-disabled="true">
                <ChevronRight aria-hidden />
              </span>
            )}
          </span>
        </div>
        <div className="issue-title text-[15px] leading-snug font-medium"><InlineCode text={selected.message} /></div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-faint">
          <SeverityBadge severity={selected.severity} />
          {selected.isNew && <span className="badge b-new">New</span>}
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden className="size-3" strokeWidth={1.75} /> {fDebt(selected.effortMinutes)} effort
          </span>
          <span className="mono">
            L{selected.range.startLine}:{selected.range.startColumn}
            {selected.range.endLine !== selected.range.startLine && `–L${selected.range.endLine}`}
          </span>
        </div>
        <div className="mono mt-2 text-[11px] text-faint" title="Stable fingerprint: survives line shifts">
          id {selected.id} · {index + 1} of {fileIssues.length} in file
        </div>
      </div>
      {rule ? (
        <>
          <div className="panel-sec">
            <h3>Rule</h3>
            <Link className="link text-sm font-medium" href={projectHref(slug, "rules/" + encodeURIComponent(rule.id), { a: analysisParam })}>
              {rule.name}
            </Link>
            <div className="mono mt-0.5 text-xs text-faint">{rule.id}</div>
          </div>
          <div className="panel-sec">
            <h3>Why is this an issue?</h3>
            <div className="prose">
              <RichText text={rule.description} />
              <RichText text={rule.rationale} />
            </div>
          </div>
          {rule.exceptions && (
            <div className="panel-sec">
              <h3>Exceptions</h3>
              <div className="prose">
                <RichText text={rule.exceptions} />
              </div>
            </div>
          )}
          {rule.noncompliantExample && (
            <div className="panel-sec">
              <h3>How to fix it</h3>
              <CodeExamples rule={rule} stacked />
            </div>
          )}
          <div className="panel-sec">
            <h3>References</h3>
            <References references={rule.references} />
          </div>
        </>
      ) : (
        <div className="panel-sec">
          <Note>The rule {selected.ruleId} is not described in this report.</Note>
        </div>
      )}
    </aside>
  );
}
