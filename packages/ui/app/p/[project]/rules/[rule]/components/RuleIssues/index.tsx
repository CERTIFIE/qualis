import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { Looks } from "@/components/shared/lib/looks";
import { IssueItem } from "@/components/shared/IssueItem";
import { CardHeader } from "@/components/shared/CardHeader";
import type { RuleIssuesProps } from "./types/rule-issues-props";
import { useI18n } from "#i18n";

/** The first five issues of a rule in this analysis, each linked to its place in the file. */
export function RuleIssues({ issues, issuesHref, issueHref }: RuleIssuesProps) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader
        title={t("rule.issues")}
        action={
          <Link className={Looks.BUTTON_SMALL} href={issuesHref}>
            {t("rule.allIssues", { count: issues.length })}
          </Link>
        }
      />
      {issues.slice(0, 5).map((i) => (
        <IssueItem key={i.id} type={i.type} message={i.message} href={issueHref(i)} severity={i.severity}>
          <span className="font-mono no-ligatures">
            {i.path}:{i.range.startLine}
          </span>
        </IssueItem>
      ))}
    </Card>
  );
}
