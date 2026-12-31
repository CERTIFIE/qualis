import type { Issue } from "@qualis/schema";
import { IssueItem } from "@/components/shared/IssueItem";
import { TypeBadge } from "@/components/shared/TypeBadge";
import { useI18n } from "#i18n";

/** An issue in the list that stands for a source that cannot be shown: with its position in words. */
export function IssueLine({ issue, href }: { issue: Issue; href: string }) {
  const { t, format } = useI18n();
  const { startLine, endLine, startColumn } = issue.range;

  return (
    <IssueItem type={issue.type} message={issue.message} href={href} scroll={false} severity={issue.severity}>
      <TypeBadge type={issue.type} />
      <span className="font-mono no-ligatures">
        {t("source.position", {
          lines: endLine === startLine ? String(startLine) : `${startLine}–${endLine}`,
          column: String(startColumn),
        })}
      </span>
      <span className="font-mono no-ligatures">{issue.ruleId}</span>
      <span>{format.debt(issue.effortMinutes)}</span>
    </IssueItem>
  );
}
