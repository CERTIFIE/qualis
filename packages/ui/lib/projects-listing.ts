import type { Favorites } from "@/types/favorites";
import type { PageProject } from "@/types/page-project";
import type { PageSolution } from "@/types/page-solution";

export type ProjectsView = "all" | "favorites";
export type PageItem = { kind: "solution"; id: string } | { kind: "project"; key: string; inSolution: string | null };
type DatedItem = { latest: string; item: PageItem };

/**
 * Decides what the Projects page shows:
 * - All: solutions and the projects that are in no solution;
 * - Favorites: favorite solutions as a whole; favorite projects of a non-favorite solution (or of none) on their own,
 *   flat, with an "in <solution>" hint; favorite projects of a favorite solution only marked inside it.
 */
export class ProjectsListing {
  /** The cards of the page, newest analysis first. */
  static items(
    view: ProjectsView,
    solutions: readonly PageSolution[],
    projects: readonly PageProject[],
    favorites: Favorites,
  ): PageItem[] {
    const shown = view === "all" ? solutions : solutions.filter((s) => favorites.solutions.includes(s.id));
    const whole = new Set(shown.map((s) => s.id));
    const solutionOf = new Map(solutions.flatMap((s) => s.projects.map((key) => [key, s.id] as const)));
    const items: DatedItem[] = shown.map((s) => ({ latest: s.latest ?? "", item: { kind: "solution", id: s.id } }));

    for (const { key, latest } of projects) {
      const inSolution = solutionOf.get(key) ?? null;

      // Not again when its solution is shown.
      if ((view === "all" || favorites.projects.includes(key)) && !(inSolution && whole.has(inSolution))) {
        items.push({ latest: latest ?? "", item: { kind: "project", key, inSolution } });
      }
    }

    return items.sort((a, b) => b.latest.localeCompare(a.latest)).map(({ item }) => item);
  }
}
