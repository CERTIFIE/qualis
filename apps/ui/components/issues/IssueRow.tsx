import Link from "next/link";
import type { Issue } from "@qualis/schema";
import { Clock } from "@/components/icons";
import { InlineCode } from "@/components/common/InlineCode";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { TYPE_ICON } from "@/components/ui";
import { fDebt } from "@/lib/format";
import type { IssuesView } from "@/lib/issues-view";
import { projectHref } from "@/lib/project";
import { TYPE_LABEL } from "@/lib/vocab";

/** One issue of the list: message, severity, type, rule, location and effort. */
export function IssueRow({ issue: i, withPath, view }: { issue: Issue; withPath: boolean; view: IssuesView }) {
  const Icon = TYPE_ICON[i.type];

  return (
    <div className="iss">
      <span className={`ic ty-${i.type}`} title={TYPE_LABEL[i.type].label}>
        <Icon aria-hidden strokeWidth={1.75} />
      </span>
      <Link className="msg" href={view.fileHref(i)}>
        <InlineCode text={i.message} />
      </Link>
      <div className="side">
        <SeverityBadge severity={i.severity} />
      </div>
      <div className="meta">
        <TypeBadge type={i.type} />
        {i.isNew && <span className="badge b-new">New</span>}
        <Link href={projectHref(view.slug, "rules/" + encodeURIComponent(i.ruleId), { a: view.analysisParam })} className="mono" title={view.ruleName.get(i.ruleId)}>
          {i.ruleId}
        </Link>
        <Link href={view.fileHref(i)} className="mono">
          {withPath ? `${i.path}:` : "L"}
          {i.range.startLine}
        </Link>
        <span title="Estimated remediation effort">
          <Clock aria-hidden strokeWidth={1.75} /> {fDebt(i.effortMinutes)}
        </span>
      </div>
    </div>
  );
}
