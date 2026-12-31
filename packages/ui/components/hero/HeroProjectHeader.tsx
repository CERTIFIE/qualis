import { Suspense } from "react";
import { FavButton } from "@/components/favorites/FavButton";
import { AnalysisSelect } from "@/components/project/AnalysisSelect";
import { AnalysisOptions } from "@/components/project/lib/analysis-options";
import { ProjectChips } from "@/components/project/ProjectChips";
import { StaleStrip } from "@/components/project/StaleStrip";
import type { ProjectHeaderProps } from "@/components/project/types/project-header-props";
import { GatePill } from "@/components/shared/GatePill";
import { PageBand } from "@/components/shared/PageBand";
import { PageTitle } from "@/components/shared/PageTitle";
import { ProjectLinks } from "@/lib/project-links";
import { useI18n } from "#i18n";

/** The top of every page of a project, as a card on the band; the way to its pages is on the side. */
export function HeroProjectHeader({ project, analysis, report, analysisParam }: ProjectHeaderProps) {
  const i18n = useI18n();
  const overview = report && { href: ProjectLinks.to(project.key, "", { a: analysisParam }) };

  return (
    <PageBand>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <PageTitle>
            {project.name}
            <FavButton kind="projects" id={project.key} name={project.name} inline />
          </PageTitle>
          <ProjectChips project={project} {...(report && { analysis: report.analysis })} />
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          {analysis && project.analyses.length > 1 && (
            <Suspense>
              <AnalysisSelect current={analysis.id} options={AnalysisOptions.of(project, i18n)} />
            </Suspense>
          )}
          <GatePill status={report?.qualityGate.status ?? null} {...overview} />
        </div>
      </div>
      {analysis && <StaleStrip folder={project.folder} analysis={analysis} />}
    </PageBand>
  );
}
