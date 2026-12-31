import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { X } from "@/lib/icons";
import type { IssuesView } from "@/lib/issues-view";
import { useI18n } from "#i18n";

/** The filters in use, each with the way to take it away; nothing without filters. */
export function ActiveFilters({ view }: { view: IssuesView }) {
  const i18n = useI18n();
  const active = view.active(i18n);

  if (!active.length) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5">
      {active.map(({ label, href }) => (
        <Link
          key={href + label}
          href={href}
          className="inline-flex items-center gap-1 rounded-sm border-[0.5px] border-line-strong bg-soft py-[3px] pr-[7px] pl-[9px] font-mono text-[11px] text-fg hover:border-fg"
          scroll={false}
        >
          {label} <X className="size-[11px]" aria-hidden strokeWidth={1.75} />
        </Link>
      ))}
      <Link className={`${Looks.LINK} text-xs`} href={view.unfilteredLink({ keepSort: true })}>
        {i18n.t("issues.clearAll")}
      </Link>
    </div>
  );
}
