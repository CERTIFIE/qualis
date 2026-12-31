import type { Report } from "@qualis/schema";
import type { ProjectTab } from "@/components/project/lib/project-tabs";

/** Props of ProjectTabsBar. */
export interface ProjectTabsBarProps {
  project: string;
  report: Report;
  active: ProjectTab;
  /** The analysis of the address, when it is not the latest. */
  analysisParam: string | undefined;
}
