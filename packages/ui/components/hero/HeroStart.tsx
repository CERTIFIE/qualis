import Link from "next/link";
import { redirect } from "next/navigation";
import { NoProjects } from "@/components/projects/NoProjects";
import { Looks } from "@/components/shared/lib/looks";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CurrentTheme } from "@/lib/current-theme";
import { BookOpen, ChevronRight, FolderGit, LayoutGrid } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import type { ProjectsPageProps } from "@/types/projects-page-props";
import { HeroMark } from "./HeroMark";
import { StartLines } from "./StartLines";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { Rich } from "@/components/shared/Rich";

const ROW = "flex min-h-[52px] items-center gap-3 border-t border-line px-4 py-2 hover:bg-soft [&>svg]:flex-none";

/** The first page: what Qualis is for, and the projects analysed last. */
export async function HeroStart({ snapshot, query }: ProjectsPageProps) {
  const { t, format } = await CurrentI18n.read();

  if (query) {
    redirect(`/projects?q=${encodeURIComponent(query)}`);
  }

  const { look, mode, moves } = await CurrentTheme.read();
  const recent = snapshot.projects.filter((p) => p.analyses.length > 0).slice(0, 3);

  return (
    <>
      <StartLines look={look} mode={mode} moves={moves} />
      <div className="mx-auto flex min-h-dvh max-w-[492px] flex-col items-center justify-center px-4 py-16 text-center">
        <HeroMark className="size-14 rounded-[14px] shadow-[0_0_60px_#6a67e6]" />
        <h1 className="mt-3 text-[26px] font-semibold tracking-[-0.02em]">qualis</h1>
        <p className="mt-1 max-w-[300px] text-[15px] text-muted">{t("start.claim")}</p>
        {recent.length ? (
          <div className={`${Looks.CARD} mt-7 w-full text-left`}>
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className={`${Looks.LABEL} text-[12px]`}>{t("start.recent")}</h2>
              <span className="font-mono text-[12.5px] text-faint">{format.integer(snapshot.projects.length)}</span>
            </div>
            {recent.map(({ key, name, folder, analyses: [latest] }) => (
              <Link key={key} href={ProjectLinks.to(key)} className={ROW}>
                <FolderGit aria-hidden className="size-[18px] text-faint" strokeWidth={1.75} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="block truncate font-mono text-[12px] text-faint">{folder}</span>
                </span>
                {latest && <StatusBadge status={latest.gate} />}
              </Link>
            ))}
            <Link href="/projects" className={ROW}>
              <LayoutGrid aria-hidden className="size-[18px] text-faint" strokeWidth={1.75} />
              <span className="flex-1">{t("projects.all")}</span>
              <ChevronRight aria-hidden className="size-[18px] text-faint" />
            </Link>
          </div>
        ) : (
          <div className="mt-7 w-full text-left">
            <NoProjects />
          </div>
        )}
        <p className="mt-5 text-[13.5px] text-muted">
          <Rich message="start.reads" />
        </p>
        <Link href="/docs" className={`${Looks.BUTTON} mt-3.5`}>
          <BookOpen aria-hidden />
          {t("page.documentation")}
        </Link>
      </div>
    </>
  );
}
