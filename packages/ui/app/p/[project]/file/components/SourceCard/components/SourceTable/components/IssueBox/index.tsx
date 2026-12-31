import Link from "next/link";
import { Badge } from "@/components/shared/Badge";
import { Looks } from "@/components/shared/lib/looks";
import { IssueColors } from "@/components/shared/lib/issue-colors";
import { Clock } from "@/lib/icons";
import { InlineCode } from "@/components/shared/InlineCode";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import { TypeBadge } from "@/components/shared/TypeBadge";
import { TypeIcon } from "@/components/shared/TypeIcon";
import { ClassNames } from "@/lib/class-names";
import type { IssueBoxProps } from "./types/issue-box-props";
import { useI18n } from "#i18n";

/** An issue under the line it ends on. */
export function IssueBox({ issue, href, isSelected }: IssueBoxProps) {
  const { t, format } = useI18n();

  return (
    <tr data-issue>
      <td aria-hidden />
      <td aria-hidden />
      <td aria-hidden />
      <td>
        <Link
          href={href}
          className={ClassNames.join(
            "sticky left-2 grid max-w-[min(760px,calc(100vw-120px))] grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1 rounded-lg border border-l-2 bg-bg px-3 py-2 text-left text-[13px] text-inherit hover:bg-soft",
            Looks.CODE_BOX,
            isSelected ? "border-fg" : `border-line ${IssueColors.TYPE_EDGE[issue.type]}`,
          )}
          scroll={false}
        >
          <span
            className={`inline-flex items-center gap-1 text-[12px] whitespace-nowrap [&_svg]:size-[13px] ${IssueColors.SEVERITY[issue.severity]}`}
            title={t(`severity.${issue.severity}`)}
          >
            <TypeIcon type={issue.type} />
          </span>
          <span className="text-fg">
            <InlineCode text={issue.message} />
          </span>
          {issue.isNew ? <Badge tone="new">{t("issue.new")}</Badge> : <span />}
          <span className="col-[2/4] flex flex-wrap items-center gap-3 text-[12px] text-faint [&_svg]:size-[11px] [&>span]:inline-flex [&>span]:items-center [&>span]:gap-[3px]">
            <TypeBadge type={issue.type} />
            <SeverityBadge severity={issue.severity} />
            <span className="font-mono no-ligatures">{issue.ruleId}</span>
            <span>
              <Clock aria-hidden strokeWidth={1.75} /> {format.debt(issue.effortMinutes)}
            </span>
          </span>
        </Link>
      </td>
    </tr>
  );
}
