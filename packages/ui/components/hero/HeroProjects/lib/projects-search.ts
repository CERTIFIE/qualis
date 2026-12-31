import type { ProjectView } from "@/lib/projects/project-view";

/** The search of the Projects page. */
export class ProjectsSearch {
  /** The projects with a text in their name, in their key or in the name of their solution. */
  static projects(projects: readonly ProjectView[], query: string): ProjectView[] {
    const text = query.toLowerCase();

    return projects.filter(({ name, key, solution }) =>
      [name, key, solution?.name ?? ""].some((s) => s.toLowerCase().includes(text)),
    );
  }
}
