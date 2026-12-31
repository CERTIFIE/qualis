import type { ProjectView } from "@/lib/projects/project-view";

/** Props of ProjectCard. */
export interface ProjectCardProps {
  project: ProjectView;
  /** Adds the "in <solution>" hint (a favorite shown on its own). */
  inSolution?: { id: string; name: string } | null;
}
