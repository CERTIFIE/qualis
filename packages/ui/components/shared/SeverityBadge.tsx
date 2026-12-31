import type { Severity } from "@qualis/schema";
import { IssueColors } from "./lib/issue-colors";
import { IssueIcons } from "./lib/issue-icons";
import { useI18n } from "#i18n";

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useI18n();
  const Icon = IssueIcons.SEVERITY[severity];

  return (
    <span className={`inline-flex items-center gap-1 text-[12px] whitespace-nowrap ${IssueColors.SEVERITY[severity]}`}>
      <Icon className="size-[13px]" aria-hidden strokeWidth={1.75} />
      {t(`severity.${severity}`)}
    </span>
  );
}
