import type { ReactNode } from "react";
import type { PageProject } from "@/types/page-project";
import type { PageSolution } from "@/types/page-solution";

/** Props of ProjectsBrowser: what there is to show, and the cards rendered on the server, by id or key. */
export interface ProjectsBrowserProps {
  solutions: PageSolution[];
  projects: PageProject[];
  solutionCards: Record<string, ReactNode>;
  projectCards: Record<string, ReactNode>;
  /** The projects of a solution as shown alone in Favorites (with their "in <solution>" hint). */
  flatCards: Record<string, ReactNode>;
}
