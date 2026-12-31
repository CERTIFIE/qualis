import type { ComponentType, ReactNode } from "react";
import type { ProjectHeaderProps } from "@/components/project/types/project-header-props";
import type { IssuesPageProps } from "./issues-page-props";
import type { OverviewPageProps } from "./overview-page-props";
import type { ProjectsPageProps } from "./projects-page-props";
import type { SolutionViewProps } from "./solution-view-props";
import type { ThemeChoice } from "./theme-choice";

/**
 * The parts of the UI that each look puts together in its own way; what they are made of is shared. A page asks
 * `Layouts` for them, and no other component knows which look is shown.
 */
export interface Layout {
  /** What is around every page. */
  Frame: ComponentType<{ theme: ThemeChoice; children: ReactNode }>;
  /** The first page, `/`. */
  Home: ComponentType<ProjectsPageProps>;
  Projects: ComponentType<ProjectsPageProps>;
  Solution: ComponentType<SolutionViewProps>;
  ProjectHeader: ComponentType<ProjectHeaderProps>;
  Overview: ComponentType<OverviewPageProps>;
  Issues: ComponentType<IssuesPageProps>;
}
