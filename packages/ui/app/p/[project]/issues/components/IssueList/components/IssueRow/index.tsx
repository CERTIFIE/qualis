import Link from "next/link";
import { Badge } from "@/components/shared/Badge";
import { IssueItem } from "@/components/shared/IssueItem";
import { Clock } from "@/lib/icons";
import { TypeBadge } from "@/components/shared/TypeBadge";
import type { IssueRowProps } from "./types/issue-row-props";
import { useI18n } from "#i18n";

export function IssueRow({ view, issue, withPath, isBeside }: IssueRowProps) {
  const { t, format } = useI18n();
  const href = isBeside ? view.besideLink(issue) : view.issueLink(issue);

  return (
    <IssueItem
      type={issue.type}
      typeTitle={t(`type.${issue.type}.label`)}
      message={issue.message}
      href={href}
      severity={issue.severity}
      scroll={!isBeside}
      isSelected={isBeside && issue === view.selected}
    >
      <TypeBadge type={issue.type} />
      {issue.isNew && <Badge tone="new">{t("issue.new")}</Badge>}
      <Link href={view.ruleLink(issue.ruleId)} className="font-mono no-ligatures" title={view.ruleName(issue.ruleId)}>
        {issue.ruleId}
      </Link>
      <Link href={view.issueLink(issue)} className="font-mono no-ligatures">
        {withPath ? `${issue.path}:` : "L"}
        {issue.range.startLine}
      </Link>
      <span title={t("issue.effortTitle")}>
        <Clock aria-hidden strokeWidth={1.75} /> {format.debt(issue.effortMinutes)}
      </span>
    </IssueItem>
  );
}
