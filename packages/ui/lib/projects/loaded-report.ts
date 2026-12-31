import type { Report } from "@qualis/schema";
import type { AnalysisSummary } from "./analysis-summary";
import type { ProjectView } from "./project-view";

/** A project, one of its analyses and its full report. */
export interface LoadedReport {
  project: ProjectView;
  analysis: AnalysisSummary;
  report: Report;
}
