import type { IssueCounts, IssueType, Severity } from "@qualis/schema";
import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { Looks } from "@/components/shared/lib/looks";
import { IssueColors } from "@/components/shared/lib/issue-colors";
import { SectionLabel } from "@/components/shared/SectionLabel";
import { ChevronRight } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { IssueIcons } from "@/components/shared/lib/issue-icons";
import { Stack } from "@/components/shared/Stack";
import type { StackRow } from "@/components/shared/types/stack-row";
import { TypeIcon } from "@/components/shared/TypeIcon";
import type { OverviewView } from "@/lib/overview-view";
import { Vocabulary } from "@/lib/vocabulary";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

function typeRow(type: IssueType, counts: IssueCounts, { t }: I18n): StackRow {
  const text = t(`type.${type}.plural`);

  return {
    key: type,
    label: (
      <>
        <TypeIcon type={type} />
        {text}
      </>
    ),
    text,
    value: counts[Vocabulary.TYPE_COUNT_KEY[type]],
    color: Vocabulary.TYPE_COLOR[type],
  };
}

function severityRow(severity: Severity, counts: IssueCounts, { t }: I18n): StackRow {
  const Icon = IssueIcons.SEVERITY[severity];
  const text = t(`severity.${severity}`);

  return {
    key: severity,
    label: (
      <>
        <Icon aria-hidden strokeWidth={1.75} className={IssueColors.SEVERITY[severity]} />
        {text}
      </>
    ),
    text,
    value: counts[severity],
    color: Vocabulary.SEVERITY_COLOR[severity],
  };
}

/** The issues of the scope by type and by severity. */
export function IssuesCard({ view }: { view: OverviewView }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const counts = view.measures.issues;
  const effort = view.issues.reduce((sum, i) => sum + i.effortMinutes, 0);

  return (
    <Card>
      <CardHeader
        title={view.isNew ? t("overview.issuesOnNew") : t("term.issues")}
        subtitle={t("overview.issuesEffort", { count: counts.total, effort: format.debt(effort) })}
        action={
          <Link className={Looks.BUTTON_SMALL} href={view.issuesLink()}>
            {t("overview.openIssues")} <ChevronRight aria-hidden />
          </Link>
        }
      />
      <CardBody className="grid gap-7 md:grid-cols-2">
        <div>
          <SectionLabel>{t("overview.byType")}</SectionLabel>
          <Stack
            label={t("overview.issuesByType")}
            total={counts.total}
            rows={Vocabulary.ISSUE_TYPES.map((type) => typeRow(type, counts, i18n))}
          />
        </div>
        <div>
          <SectionLabel>{t("overview.bySeverity")}</SectionLabel>
          <Stack
            label={t("overview.issuesBySeverity")}
            total={counts.total}
            rows={Vocabulary.SEVERITIES.map((severity) => severityRow(severity, counts, i18n))}
          />
        </div>
      </CardBody>
    </Card>
  );
}
