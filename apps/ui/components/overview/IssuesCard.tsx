import { useTranslations } from "next-intl";
import Link from "next/link";
import { ISSUE_TYPES, SEVERITIES, SEVERITY_COLOR, TYPE_COLOR, TYPE_COUNT_KEY } from "@/lib/vocab";
import { ChevronRight } from "@/components/icons";
import { TYPE_ICON, SEVERITY_ICON } from "@/components/ui";
import { CardHeader } from "@/components/common/CardHeader";
import { Stack } from "@/components/common/Stack";
import { fDebt, fInt } from "@/lib/format";
import { scopeMeasures, type OverviewCardProps } from "./model";

/** Issues card: issues of the scope by type and by severity. */
export function IssuesCard({ report, isNew, links }: OverviewCardProps) {
  const t = useTranslations("overview.issues");
  const tv = useTranslations("vocab");
  const m = scopeMeasures(report, isNew);
  const scoped = isNew ? report.issues.filter((i) => i.isNew) : report.issues;
  const effort = scoped.reduce((a, i) => a + i.effortMinutes, 0);
  const allIssuesHref = links.issues?.(isNew ? "new=1" : "");

  return (
    <div className="card">
      <CardHeader
        title={isNew ? t("newTitle") : t("title")}
        subtitle={t("subtitle", { count: fInt(m.issues.total), effort: fDebt(effort) })}
        action={
          allIssuesHref && (
            <Link className="btn sm" href={allIssuesHref}>
              {t("open")} <ChevronRight aria-hidden />
            </Link>
          )
        }
      />
      <div className="card-bd grid gap-7 md:grid-cols-2">
        <div>
          <div className="sec-label">{t("byType")}</div>
          <Stack
            label={t("byTypeLabel")}
            total={m.issues.total}
            rows={ISSUE_TYPES.map((type) => {
              const Icon = TYPE_ICON[type];
              const label = tv(`type.${type}.plural`);

              return { key: type, label: <><Icon aria-hidden strokeWidth={1.75} className={`ty-${type}`} />{label}</>, text: label, value: m.issues[TYPE_COUNT_KEY[type]], color: TYPE_COLOR[type] };
            })}
          />
        </div>
        <div>
          <div className="sec-label">{t("bySeverity")}</div>
          <Stack
            label={t("bySeverityLabel")}
            total={m.issues.total}
            rows={SEVERITIES.map((s) => {
              const Icon = SEVERITY_ICON[s];
              const label = tv(`severity.${s}`);

              return { key: s, label: <><Icon aria-hidden strokeWidth={1.75} className={`sev-${s}`} />{label}</>, text: label, value: m.issues[s], color: SEVERITY_COLOR[s] };
            })}
          />
        </div>
      </div>
    </div>
  );
}
