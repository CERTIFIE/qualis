import Link from "next/link";
import { Count } from "../Count";
import type { TabsBarProps } from "./types/tabs-bar-props";
import { useI18n } from "#i18n";

/** The tabs of the pages of a project or a solution, on the bottom edge of its header. */
export function TabsBar({ label, tabs }: TabsBarProps) {
  const { format } = useI18n();

  return (
    <nav className="flex max-w-full gap-[22px] overflow-x-auto [scrollbar-width:none]" aria-label={label}>
      {tabs.map(({ tab, text, href, count, isCurrent }) => (
        <Link
          key={tab}
          href={href}
          className="-mb-px inline-flex items-center gap-[7px] border-b border-transparent pb-3 font-mono text-[11px] tracking-[0.08em] whitespace-nowrap text-faint uppercase hover:text-fg aria-[current=page]:border-fg aria-[current=page]:text-fg"
          aria-current={isCurrent ? "page" : undefined}
        >
          {text}
          {count !== null && <Count>· {format.integer(count)}</Count>}
        </Link>
      ))}
    </nav>
  );
}
