import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ActiveRule, Issue } from "@qualis/schema";
import { TYPE_ICON } from "@/components/ui";
import { CardHeader } from "@/components/common/CardHeader";
import { InlineCode } from "@/components/common/InlineCode";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { fInt } from "@/lib/format";
import { projectHref } from "@/lib/project";

/** The first issues of a rule in this analysis. */
export function RuleIssues({ rule, issues, slug, analysisParam, issuesHref }: { rule: ActiveRule; issues: Issue[]; slug: string; analysisParam: string | undefined; issuesHref: string }) {
  const t = useTranslations("rule");
  const Icon = TYPE_ICON[rule.type];

  if (!(issues.length > 0)) {
    return null;
  }

  return (
    <div className="card">
      <CardHeader
        title={t("issues")}
        action={
          <Link className="btn sm" href={issuesHref}>
            {t("all", { count: fInt(issues.length) })}
          </Link>
        }
      />
      {issues.slice(0, 5).map((i) => (
        <div key={i.id} className="iss">
          <span className={`ic ty-${i.type}`}>
            <Icon aria-hidden strokeWidth={1.75} />
          </span>
          <Link className="msg" href={projectHref(slug, "file", { a: analysisParam, path: i.path, issue: i.id })}>
            <InlineCode text={i.message} />
          </Link>
          <div className="side">
            <SeverityBadge severity={i.severity} />
          </div>
          <div className="meta">
            <span className="mono">
              {i.path}:{i.range.startLine}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
