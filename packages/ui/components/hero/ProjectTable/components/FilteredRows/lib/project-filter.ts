import type { ProjectsView } from "@/lib/projects-listing";
import type { Favorites } from "@/types/favorites";
import type { TableRow } from "../types/table-row";

export type Filter = ProjectsView | "failing";

/** The rows that each filter of the table leaves. */
export class ProjectFilter {
  static of(rows: TableRow[], favorites: Favorites): Record<Filter, TableRow[]> {
    return {
      all: rows,
      failing: rows.filter((row) => row.isFailing),
      favorites: rows.filter(
        ({ key, solution }) =>
          favorites.projects.includes(key) || (solution !== null && favorites.solutions.includes(solution)),
      ),
    };
  }
}
