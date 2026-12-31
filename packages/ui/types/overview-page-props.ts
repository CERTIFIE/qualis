import type { OverviewView } from "@/lib/overview-view";
import type { LoadedProject } from "./loaded-project";

/** What the Overview of a project shows. */
export interface OverviewPageProps {
  view: OverviewView;
  loaded: LoadedProject;
}
