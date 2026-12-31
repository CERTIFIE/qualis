import type { ProjectsView } from "@/lib/projects-listing";

/** Props of ViewSwitch: the choice, and how many cards each view has. */
export interface ViewSwitchProps {
  view: ProjectsView;
  counts: Record<ProjectsView, number>;
}
