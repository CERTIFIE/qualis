import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { Looks } from "@/components/shared/lib/looks";
import { PageTitle } from "@/components/shared/PageTitle";
import { Trail } from "@/components/shared/Trail";
import { Chip } from "@/components/shared/Chip";
import { IssueColors } from "@/components/shared/lib/issue-colors";
import { ChevronRight, Clock } from "@/lib/icons";
import { DocLink } from "@/components/shared/DocLink";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import { TypeBadge } from "@/components/shared/TypeBadge";
import { IssueIcons } from "@/components/shared/lib/issue-icons";
import type { RuleHeroProps } from "./types/rule-hero-props";
import { useI18n } from "#i18n";

/** The head of a rule's page: its name, id, type, severity, effort, languages and tags, and its issues. */
export function RuleHero({ rule, issueCount, rulesHref, issuesHref }: RuleHeroProps) {
  const { t, format } = useI18n();
  const Icon = IssueIcons.TYPE[rule.type];
  const key = rule.id.slice(rule.id.indexOf(":") + 1);

  return (
    <Card className="p-6 phone:px-4 phone:py-[18px]">
      <Trail>
        <Link href={rulesHref}>{t("page.rules")}</Link>
        <ChevronRight aria-hidden className="size-3" />
        <span>{rule.plugin}</span>
      </Trail>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <span className="grid size-11 flex-none place-items-center rounded-lg border border-line-strong bg-soft phone:hidden">
            <Icon aria-hidden strokeWidth={1.75} className={`size-5 ${IssueColors.TYPE[rule.type]}`} />
          </span>
          <div className="min-w-0">
            <PageTitle>
              {rule.name}
              {!rule.external && (
                <DocLink
                  isLarge
                  href={`/docs/rules/${encodeURIComponent(rule.plugin)}/${encodeURIComponent(key)}`}
                  label={t("rule.documentation")}
                />
              )}
            </PageTitle>
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              <Chip>
                <code>{rule.id}</code>
              </Chip>
              <TypeBadge type={rule.type} />
              <Chip>
                <SeverityBadge severity={rule.severity} />
                {rule.severity !== rule.defaultSeverity && (
                  <span className="text-faint">
                    {t("rule.defaultSeverity", { severity: t(`severity.${rule.defaultSeverity}`) })}
                  </span>
                )}
              </Chip>
              <Chip>
                <Clock aria-hidden strokeWidth={1.75} />
                {t("rule.effort", { effort: format.debt(rule.effortMinutes) })}
              </Chip>
              {rule.languages.map((l) => (
                <Chip key={l}>{l}</Chip>
              ))}
              {rule.tags.map((tag) => (
                <Chip key={tag}>#{tag}</Chip>
              ))}
            </div>
          </div>
        </div>
        <Link className={issueCount ? Looks.BUTTON_PRIMARY : Looks.BUTTON} href={issuesHref}>
          {t("rule.issuesInProject", { count: issueCount })} <ChevronRight aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
