import Link from "next/link";
import { NoProjects } from "@/components/projects/NoProjects";
import { ReadingProblems } from "@/components/projects/ReadingProblems";
import { Card } from "@/components/shared/Card";
import { CardLooks } from "@/components/shared/lib/card-looks";
import { Looks } from "@/components/shared/lib/looks";
import { Note } from "@/components/shared/Note";
import { PageWidth } from "@/components/shared/PageWidth";
import { Tile } from "@/components/shared/Tile";
import { Bug, CircleX, Clock, Folders, Hourglass, X } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectsSearch } from "@/components/hero/HeroProjects/lib/projects-search";
import { SolutionSummary } from "@/lib/solution-summary";
import type { ProjectsPageProps } from "@/types/projects-page-props";
import { JoinedTiles } from "../JoinedTiles";
import { ProjectTable } from "../ProjectTable";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The projects as one table, under what they are all together. */
export function HeroProjects({ snapshot, query }: ProjectsPageProps) {
  const { t, format } = useI18n();
  const { projects, solutions } = snapshot;

  if (!projects.length) {
    return (
      <PageWidth>
        <NoProjects />
      </PageWidth>
    );
  }

  const all = SolutionSummary.of(projects.map(SolutionSummary.member));
  const found = ProjectsSearch.projects(projects, query);

  return (
    <PageWidth>
      <Card>
        <div className={CardLooks.HEADER}>
          <h1 className="text-[17px] font-semibold tracking-[-0.01em]">{t("projects.all")}</h1>
          <span className="text-[12.5px] text-faint">
            {t("count.projects", { count: projects.length })} · {t("count.solutions", { count: solutions.length })} ·{" "}
            {t("count.analyses", { count: all.analyses })}
          </span>
        </div>
        <JoinedTiles>
          <Tile
            icon={CircleX}
            label={t("projects.failing")}
            value={
              <>
                <Rich
                  message="projects.failingOf"
                  params={{ failed: all.gate.failed.length, total: all.analysed }}
                  tags={{ small: (text) => <small>{text}</small> }}
                />
              </>
            }
            sub={all.gate.failed.map((p) => p.name).join(", ") || t("projects.noneFailing")}
          />
          <Tile
            icon={Bug}
            label={t("term.issues")}
            value={format.integer(all.issues)}
            sub={t("projects.inLines", { count: all.ncloc })}
          />
          <Tile
            icon={Hourglass}
            label={t("term.technicalDebt")}
            value={format.debt(all.debtMinutes)}
            sub={t("solution.debtRatio", { ratio: format.percent(all.debtRatio, 2) })}
          />
          <Tile
            icon={Clock}
            label={t("projects.latest")}
            value={all.latest ? format.day(all.latest) : "—"}
            sub={projects[0]?.name}
          />
        </JoinedTiles>
      </Card>
      <ReadingProblems projects={projects} />
      {/* On a phone there is no rail to list them. */}
      <nav aria-label={t("page.solutions")} className="mt-3.5 hidden flex-wrap gap-2 phone:flex">
        {solutions.map(({ id, name }) => (
          <Link key={id} href={ProjectLinks.toSolution(id)} className={Looks.BUTTON}>
            <Folders aria-hidden /> {name}
          </Link>
        ))}
      </nav>
      {query && (
        <div className="mt-3.5 flex items-center gap-2 text-[13px] text-muted">
          {t("projects.matching", { count: found.length, query })}
          <Link href="/projects" className={Looks.BUTTON_SMALL}>
            <X aria-hidden /> {t("action.clear")}
          </Link>
        </div>
      )}
      <div className="mt-3.5">
        {found.length ? (
          <ProjectTable title={t("page.projects")} projects={found} />
        ) : (
          <Card>
            <Note>{t("projects.noMatch", { query })}</Note>
          </Card>
        )}
      </div>
    </PageWidth>
  );
}
