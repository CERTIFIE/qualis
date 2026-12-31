"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { NoFavorites } from "@/components/favorites/NoFavorites";
import { useFavorites } from "@/components/favorites/lib/use-favorites";
import { Count } from "@/components/shared/Count";
import { DataTable } from "@/components/shared/DataTable";
import { CardLooks } from "@/components/shared/lib/card-looks";
import { Looks } from "@/components/shared/lib/looks";
import { Note } from "@/components/shared/Note";
import { Segmented } from "@/components/shared/Segmented";
import { FavoritesStorage } from "@/lib/favorites-storage";
import type { ProjectsView } from "@/lib/projects-listing";
import { ProjectFilter, type Filter } from "./lib/project-filter";
import type { TableRow } from "./types/table-row";
import { useI18n } from "#i18n";

const FILTERS: readonly Filter[] = ["all", "failing", "favorites"];

/** The table with its filter. The rows are drawn on the server and picked here. */
export function FilteredRows({ title, head, rows }: { title: string; head: ReactNode; rows: TableRow[] }) {
  const { t } = useI18n();
  const favorites = useFavorites();
  // All or the favorites is remembered in this browser; the failing ones are a look at this moment.
  const view = useSyncExternalStore<ProjectsView>(FavoritesStorage.subscribe, FavoritesStorage.view, () => "all");
  const [isFailing, setFailing] = useState(false);
  const current = isFailing ? "failing" : view;
  const found = ProjectFilter.of(rows, favorites);
  const choose = (filter: Filter) => {
    setFailing(filter === "failing");

    if (filter !== "failing") {
      FavoritesStorage.show(filter);
    }
  };

  return (
    <div className={Looks.CARD}>
      <div className={CardLooks.HEADER}>
        <h2 className={CardLooks.TITLE}>{title}</h2>
        <Segmented label={t("favorites.show")}>
          {FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              className={Looks.SEGMENT}
              aria-pressed={filter === current}
              onClick={() => choose(filter)}
            >
              {t(`favorites.${filter}`)}
              <Count>{found[filter].length}</Count>
            </button>
          ))}
        </Segmented>
      </div>
      {found[current].length > 0 && (
        <DataTable>
          <thead>{head}</thead>
          <tbody>{found[current].map(({ row }) => row)}</tbody>
        </DataTable>
      )}
      {current === "failing" && !found.failing.length && (
        <div className="px-4 py-3">
          <Note>{t("projects.noneFails")}</Note>
        </div>
      )}
      {current === "favorites" && !found.favorites.length && (
        <div className="p-3.5">
          <NoFavorites />
        </div>
      )}
    </div>
  );
}
