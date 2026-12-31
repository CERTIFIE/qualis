import { PageBand } from "@/components/shared/PageBand";
import { PageTitle } from "@/components/shared/PageTitle";
import { PageWidth } from "@/components/shared/PageWidth";
import { Trail } from "@/components/shared/Trail";
import type { ProjectsPageProps } from "@/types/projects-page-props";
import { NoProjects } from "./NoProjects";
import { ProjectsResults } from "./ProjectsResults";
import { ProjectsTiles } from "./ProjectsTiles";
import { ReadingProblems } from "./ReadingProblems";
import { useI18n } from "#i18n";

/** The projects as cards, under their totals. */
export function ReadProjects({ snapshot, query }: ProjectsPageProps) {
  const { t } = useI18n();
  const isEmpty = snapshot.projects.length === 0;

  return (
    <>
      <PageBand>
        <Trail>Qualis</Trail>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <PageTitle>{t("page.projects")}</PageTitle>
            <div className="mt-1.5 max-w-[680px] text-[13px] text-muted">
              {isEmpty ? t("projects.noneFound") : t("projects.subtitle")}
            </div>
          </div>
        </div>
      </PageBand>
      <PageWidth>
        {isEmpty ? (
          <NoProjects />
        ) : (
          <>
            <ProjectsTiles {...snapshot} />
            <ReadingProblems projects={snapshot.projects} />
            <ProjectsResults snapshot={snapshot} query={query} />
          </>
        )}
      </PageWidth>
    </>
  );
}
