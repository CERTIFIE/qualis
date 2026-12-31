import type { Issue } from "@qualis/schema";
import { Badge } from "@/components/shared/Badge";
import { Looks } from "@/components/shared/lib/looks";
import { ChevronLeft, ChevronRight, Clock } from "@/lib/icons";
import { InlineCode } from "@/components/shared/InlineCode";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import { TypeBadge } from "@/components/shared/TypeBadge";
import type { FileView } from "@/lib/file-view";
import { PanelLooks } from "@/components/shared/lib/panel-looks";
import { IssueStep } from "./components/IssueStep";
import { useI18n } from "#i18n";

/** The selected issue, with the way to the ones before and after it. */
export function IssueSummary({ view, issue }: { view: FileView; issue: Issue }) {
  const { t, format } = useI18n();
  const { startLine, startColumn, endLine } = issue.range;
  const position = view.issues.indexOf(issue);
  const [previous, next] = [view.issues[position - 1], view.issues[position + 1]];

  return (
    <div className={PanelLooks.SECTION}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <TypeBadge type={issue.type} />
          <span className={`${Looks.LABEL} flex flex-wrap items-center gap-1.5 text-[10.5px] text-faint`}>
            {t(`type.${issue.type}.characteristic`)}
          </span>
        </span>
        <span className="flex gap-1">
          <IssueStep icon={ChevronLeft} label={t("issue.previous")} href={previous && view.issueLink(previous)} />
          <IssueStep icon={ChevronRight} label={t("issue.next")} href={next && view.issueLink(next)} />
        </span>
      </div>
      <div className={`${Looks.CODE_BOX} text-[15px] leading-snug font-medium`}>
        <InlineCode text={issue.message} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-faint">
        <SeverityBadge severity={issue.severity} />
        {issue.isNew && <Badge tone="new">{t("issue.new")}</Badge>}
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-3" strokeWidth={1.75} />{" "}
          {t("issue.effort", { effort: format.debt(issue.effortMinutes) })}
        </span>
        <span className="font-mono no-ligatures">
          L{startLine}:{startColumn}
          {endLine !== startLine && `–L${endLine}`}
        </span>
      </div>
      <div className="font-mono no-ligatures mt-2 text-[11px] text-faint" title={t("issue.fingerprint")}>
        {t("issue.position", { id: issue.id, position: position + 1, total: view.issues.length })}
      </div>
    </div>
  );
}
