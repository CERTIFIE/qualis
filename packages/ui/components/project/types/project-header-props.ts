import type { Report } from "@qualis/schema";
import type { ProjectTab } from "../lib/project-tabs";
import type { AnalysisSummary } from "@/lib/projects/analysis-summary";
import type { ProjectView } from "@/lib/projects/project-view";

/** Props of ProjectHeader: without an analysis, only what is known of the project. */
export interface ProjectHeaderProps {
  project: ProjectView;
  analysis?: AnalysisSummary;
  report?: Report;
  active: ProjectTab;
  /** The analysis of the address, when it is not the latest. */
  analysisParam?: string | undefined;
}
