import type { Report } from "@qualis/schema";
import type { ProjectTab } from "@/components/project/lib/project-tabs";
import type { ProjectView } from "@/lib/projects/project-view";

/** Props of ProjectTabsBar. */
export interface ProjectTabsBarProps {
  project: ProjectView;
  report: Report;
  active: ProjectTab;
  /** The analysis of the address, when it is not the latest. */
  analysisParam: string | undefined;
}
