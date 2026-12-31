import type { ProjectView } from "./projects/project-view";

/** The issues of the analyses of a project, for the chart of its card. */
export class IssueTrend {
  /** Oldest first, with the analyses whose quality gate failed. */
  static of(project: ProjectView): Array<{ date: string; value: number; failed: boolean }> {
    return project.analyses
      .map((a) => ({ date: a.finishedAt, value: a.issues, failed: a.gate === "failed" }))
      .reverse();
  }
}
