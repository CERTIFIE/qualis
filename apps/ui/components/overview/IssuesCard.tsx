import Link from "next/link";
import { ISSUE_TYPES, SEVERITIES, SEVERITY_COLOR, SEVERITY_LABEL, TYPE_COLOR, TYPE_COUNT_KEY, TYPE_LABEL } from "@/lib/vocab";
import { ChevronRight } from "@/components/icons";
import { TYPE_ICON, SEVERITY_ICON } from "@/components/ui";
import { CardHeader } from "@/components/common/CardHeader";
import { Stack } from "@/components/common/Stack";
import { fDebt, fInt } from "@/lib/format";
import { scopeMeasures, type OverviewCardProps } from "./model";

/** Issues card: issues of the scope by type and by severity. */
export function IssuesCard({ report, isNew, links }: OverviewCardProps) {
  const m = scopeMeasures(report, isNew);
  const scoped = isNew ? report.issues.filter((i) => i.isNew) : report.issues;
  const effort = scoped.reduce((a, i) => a + i.effortMinutes, 0);
  const allIssuesHref = links.issues?.(isNew ? "new=1" : "");

  return (
    <div className="card">
      <CardHeader
        title={isNew ? "Issues on new code" : "Issues"}
        subtitle={`${fInt(m.issues.total)} issues · ${fDebt(effort)} estimated effort`}
        action={
          allIssuesHref && (
            <Link className="btn sm" href={allIssuesHref}>
              Open issues <ChevronRight aria-hidden />
            </Link>
          )
        }
      />
      <div className="card-bd grid gap-7 md:grid-cols-2">
        <div>
          <div className="sec-label">By type</div>
          <Stack
            label="Issues by type"
            total={m.issues.total}
            rows={ISSUE_TYPES.map((t) => {
              const Icon = TYPE_ICON[t];

              return { key: t, label: <><Icon aria-hidden strokeWidth={1.75} className={`ty-${t}`} />{TYPE_LABEL[t].plural}</>, text: TYPE_LABEL[t].plural, value: m.issues[TYPE_COUNT_KEY[t]], color: TYPE_COLOR[t] };
            })}
          />
        </div>
        <div>
          <div className="sec-label">By severity</div>
          <Stack
            label="Issues by severity"
            total={m.issues.total}
            rows={SEVERITIES.map((s) => {
              const Icon = SEVERITY_ICON[s];

              return { key: s, label: <><Icon aria-hidden strokeWidth={1.75} className={`sev-${s}`} />{SEVERITY_LABEL[s]}</>, text: SEVERITY_LABEL[s], value: m.issues[s], color: SEVERITY_COLOR[s] };
            })}
          />
        </div>
      </div>
    </div>
  );
}
