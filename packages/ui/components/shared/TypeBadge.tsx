import type { IssueType } from "@qualis/schema";
import { IssueColors } from "./lib/issue-colors";
import { useI18n } from "#i18n";

export function TypeBadge({ type }: { type: IssueType }) {
  const { t } = useI18n();

  return (
    <span
      className={`inline-flex items-center rounded-sm border-[0.5px] px-1.5 py-px font-mono text-[10px] leading-[1.7] tracking-[0.06em] whitespace-nowrap uppercase ${IssueColors.TYPE_BADGE[type]}`}
    >
      {t(`type.${type}.badge`)}
    </span>
  );
}
