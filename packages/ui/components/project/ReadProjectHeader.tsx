import { Suspense } from "react";
import { PageBand } from "@/components/shared/PageBand";
import { PageTitle } from "@/components/shared/PageTitle";
import { FavButton } from "@/components/favorites/FavButton";
import { GatePill } from "@/components/shared/GatePill";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectTabsBar } from "./ProjectTabsBar";
import { AnalysisSelect } from "./AnalysisSelect";
import { FailedGate } from "./FailedGate";
import { AnalysisOptions } from "./lib/analysis-options";
import type { ProjectHeaderProps } from "./types/project-header-props";
import { ProjectChips } from "./ProjectChips";
import { ProjectTrail } from "./ProjectTrail";
import { StaleStrip } from "./StaleStrip";
import { useI18n } from "#i18n";

/** The top of every page of a project: its name, the analysis shown, the quality gate and the tabs. */
export function ReadProjectHeader({ project, analysis, report, active, analysisParam }: ProjectHeaderProps) {
  const i18n = useI18n();
  const gate = report?.qualityGate;
  const overview = report && { href: ProjectLinks.to(project.key, "", { a: analysisParam }) };

  return (
    <PageBand
      tabs={
        report && <ProjectTabsBar project={project.key} report={report} active={active} analysisParam={analysisParam} />
      }
    >
      <ProjectTrail project={project} />
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <PageTitle>
            {project.name}
            <FavButton kind="projects" id={project.key} name={project.name} inline />
          </PageTitle>
          <ProjectChips project={project} {...(report && { analysis: report.analysis })} />
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="grid auto-cols-[1fr] grid-flow-col items-end gap-2.5">
            {analysis && project.analyses.length > 1 && (
              <Suspense>
                <AnalysisSelect current={analysis.id} options={AnalysisOptions.of(project, i18n)} />
              </Suspense>
            )}
          </div>
          <GatePill status={gate?.status ?? null} {...overview} />
        </div>
      </div>
      {analysis && <StaleStrip folder={project.folder} analysis={analysis} />}
      {gate && <FailedGate gate={gate} />}
    </PageBand>
  );
}
