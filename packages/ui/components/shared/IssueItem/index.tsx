import Link from "next/link";
import { InlineCode } from "../InlineCode";
import { IssueColors } from "../lib/issue-colors";
import type { IssueItemProps } from "./types/issue-item-props";
import { Looks } from "../lib/looks";
import { SeverityBadge } from "../SeverityBadge";
import { TypeIcon } from "../TypeIcon";

/** An issue in a list: its type, its message, its severity and, under them, the facts given as `children`. */
export function IssueItem({ type, typeTitle, message, href, scroll, severity, isSelected, children }: IssueItemProps) {
  return (
    <div
      data-slot="issue"
      aria-current={isSelected ? "true" : undefined}
      className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-b-0 hover:bg-soft aria-[current=true]:bg-accent-soft aria-[current=true]:shadow-[inset_3px_0_0_var(--accent)] phone:grid-cols-[auto_1fr] phone:px-3.5"
    >
      <span
        className={`mt-0.5 grid size-6 min-w-0 place-items-center rounded-md border border-line [&_svg]:size-[13px] ${IssueColors.TYPE[type]}`}
        title={typeTitle}
      >
        <TypeIcon type={type} />
      </span>
      <Link
        className={`min-w-0 text-[13.5px] leading-normal wrap-anywhere hover:underline hover:decoration-line-strong hover:underline-offset-[3px] ${Looks.CODE_BOX}`}
        href={href}
        scroll={scroll}
      >
        <InlineCode text={message} />
      </Link>
      <div className="flex min-w-0 flex-col items-end gap-1 phone:col-[2] phone:flex-row phone:items-center">
        <SeverityBadge severity={severity} />
      </div>
      <div className="col-[2/4] flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] text-faint *:wrap-anywhere phone:col-[2] [&_a:hover]:text-fg [&_a:hover]:underline [&_svg]:size-[11px] [&_svg]:align-[-1px] [&>span]:inline-flex [&>span]:items-center [&>span]:gap-[3px]">
        {children}
      </div>
    </div>
  );
}
