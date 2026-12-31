import type { Issue } from "@qualis/schema";
import { Badge } from "@/components/shared/Badge";
import { IssueItem } from "@/components/shared/IssueItem";
import { TypeBadge } from "@/components/shared/TypeBadge";
import type { OverviewView } from "@/lib/overview-view";
import { useI18n } from "#i18n";

/** Issues to fix, each one opened beside the list. */
export function CauseRows({ view, issues }: { view: OverviewView; issues: readonly Issue[] }) {
  const { t, format } = useI18n();

  return issues.map((issue) => (
    <IssueItem
      key={issue.id}
      type={issue.type}
      message={issue.message}
      href={view.self({ issue: issue.id })}
      scroll={false}
      severity={issue.severity}
      isSelected={issue.id === view.query.issue}
    >
      <TypeBadge type={issue.type} />
      {issue.isNew && <Badge tone="new">{t("issue.new")}</Badge>}
      <span className="font-mono no-ligatures">
        {issue.path}:{issue.range.startLine}
      </span>
      <span>{format.debt(issue.effortMinutes)}</span>
    </IssueItem>
  ));
}
