import Link from "next/link";
import { Count } from "@/components/shared/Count";
import { ProjectTabs } from "../lib/project-tabs";
import type { ProjectTabsBarProps } from "./types/project-tabs-bar-props";
import { useI18n } from "#i18n";

/** The tabs of the pages of a project, on the bottom edge of its header. */
export function ProjectTabsBar({ project, report, active, analysisParam }: ProjectTabsBarProps) {
  const { t, format } = useI18n();

  return (
    <nav
      className="flex max-w-full gap-[22px] overflow-x-auto [scrollbar-width:none]"
      aria-label={t("projects.project")}
    >
      {ProjectTabs.of(project, report, analysisParam).map(({ tab, href, count }) => (
        <Link
          key={tab}
          href={href}
          className="-mb-px inline-flex items-center gap-[7px] border-b border-transparent pb-3 font-mono text-[11px] tracking-[0.08em] whitespace-nowrap text-faint uppercase hover:text-fg aria-[current=page]:border-fg aria-[current=page]:text-fg"
          aria-current={tab === active ? "page" : undefined}
        >
          {t(`page.${tab}`)}
          {count !== null && <Count>· {format.integer(count)}</Count>}
        </Link>
      ))}
    </nav>
  );
}
