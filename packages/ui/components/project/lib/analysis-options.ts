import type { I18n } from "@/lib/i18n/i18n";
import type { ProjectView } from "@/lib/projects/project-view";

/** The analyses of a project, for the select: the day, the branch, and whether it is the latest. */
export class AnalysisOptions {
  static of({ analyses }: ProjectView, { t, format }: I18n): Array<{ id: string; label: string }> {
    return analyses.map(({ id, finishedAt, branch }, index) => ({
      id,
      label: [format.day(finishedAt), branch, t(index === 0 ? "history.isLatest" : "history.isPast")]
        .filter(Boolean)
        .join(" · "),
    }));
  }
}
