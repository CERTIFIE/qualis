import { ProjectTable } from "@/components/hero/ProjectTable";
import { Card } from "@/components/shared/Card";
import { CardGrid } from "@/components/shared/CardGrid";
import { PageWidth } from "@/components/shared/PageWidth";
import type { SolutionViewProps } from "@/types/solution-view-props";
import { NoSolutionProjects } from "./NoSolutionProjects";
import { SolutionGates } from "./SolutionGates";
import { SolutionHeader } from "./SolutionHeader";
import { SolutionRatings } from "./SolutionRatings";
import { SolutionTiles } from "./SolutionTiles";
import { useI18n } from "#i18n";

/** A solution: the measures of its projects put together, then its projects in a table. */
export function HeroSolution({ solution, projects, metrics }: SolutionViewProps) {
  const { t } = useI18n();

  return (
    <>
      <SolutionHeader solution={solution} metrics={metrics} />
      <PageWidth>
        {projects.length ? (
          <div className="grid gap-3.5">
            <SolutionTiles metrics={metrics} />
            <ProjectTable title={t("solution.projects")} projects={projects} />
            <CardGrid columns="2">
              <SolutionGates projects={projects} gate={metrics.gate} />
              <SolutionRatings metrics={metrics} />
            </CardGrid>
          </div>
        ) : (
          <Card>
            <NoSolutionProjects />
          </Card>
        )}
      </PageWidth>
    </>
  );
}
