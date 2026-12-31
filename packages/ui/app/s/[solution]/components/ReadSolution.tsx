import { Card } from "@/components/shared/Card";
import { CardGrid } from "@/components/shared/CardGrid";
import { Note } from "@/components/shared/Note";
import { PageWidth } from "@/components/shared/PageWidth";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { ProjectsGrid } from "@/components/projects/ProjectsGrid";
import { ProjectsTitle } from "@/components/projects/ProjectsTitle";
import type { SolutionViewProps } from "@/types/solution-view-props";
import { NoSolutionProjects } from "./NoSolutionProjects";
import { SolutionGates } from "./SolutionGates";
import { SolutionHeader } from "./SolutionHeader";
import { SolutionRatings } from "./SolutionRatings";
import { SolutionTiles } from "./SolutionTiles";
import { useI18n } from "#i18n";

/** A solution: the measures of its projects put together, then a card for each project. */
export function ReadSolution({ solution, projects, metrics }: SolutionViewProps) {
  const { t } = useI18n();

  if (!projects.length) {
    return (
      <>
        <SolutionHeader solution={solution} metrics={metrics} />
        <PageWidth>
          <Card>
            <NoSolutionProjects />
          </Card>
        </PageWidth>
      </>
    );
  }

  return (
    <>
      <SolutionHeader solution={solution} metrics={metrics} />
      <PageWidth>
        <SolutionTiles metrics={metrics} />
        <CardGrid columns="2" className="mt-3.5">
          <SolutionGates projects={projects} gate={metrics.gate} />
          <SolutionRatings metrics={metrics} />
        </CardGrid>
        <div className="mt-3.5">
          <Note>{t("solution.howSummed")}</Note>
        </div>
        <ProjectsTitle title={t("solution.projects")} />
        <ProjectsGrid>
          {projects.map((project) => (
            <ProjectCard key={project.key} project={project} />
          ))}
        </ProjectsGrid>
      </PageWidth>
    </>
  );
}
