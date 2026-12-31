"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { ProjectsGrid } from "@/components/projects/ProjectsGrid";
import { ProjectsTitle } from "@/components/projects/ProjectsTitle";
import { Bookmark } from "@/lib/icons";
import { FavoritesStorage } from "@/lib/favorites-storage";
import { ProjectsListing, type PageItem, type ProjectsView } from "@/lib/projects-listing";
import { NoFavorites } from "../NoFavorites";
import type { ProjectsBrowserProps } from "./types/projects-browser-props";
import { useFavorites } from "../lib/use-favorites";
import { ViewSwitch } from "./components/ViewSwitch";
import { useI18n } from "#i18n";

/** The card of an item, among those rendered on the server. */
function cardOf(item: PageItem, { solutionCards, projectCards, flatCards }: ProjectsBrowserProps): ReactNode {
  if (item.kind === "solution") {
    return solutionCards[item.id];
  }

  return item.inSolution ? flatCards[item.key] : projectCards[item.key];
}

/** The cards of the Projects page with the All / Favorites switch. Cards are rendered on the server and picked here. */
export function ProjectsBrowser(props: ProjectsBrowserProps) {
  const { t } = useI18n();
  const favorites = useFavorites();
  const view = useSyncExternalStore<ProjectsView>(FavoritesStorage.subscribe, FavoritesStorage.view, () => "all");
  const listing = {
    all: ProjectsListing.items("all", props.solutions, props.projects, favorites),
    favorites: ProjectsListing.items("favorites", props.solutions, props.projects, favorites),
  };
  const items = listing[view];

  return (
    <>
      <ProjectsTitle title={view === "favorites" ? t("favorites.favorites") : t("projects.all")}>
        <ViewSwitch view={view} counts={{ all: listing.all.length, favorites: listing.favorites.length }} />
      </ProjectsTitle>
      {view === "favorites" && items.length > 0 && (
        <div className="-mt-1 mb-3.5 flex items-center gap-2 text-[12.5px] text-faint">
          <Bookmark className="size-3.5 text-accent" aria-hidden />
          <span>{t("favorites.explained")}</span>
        </div>
      )}
      {items.length ? (
        <ProjectsGrid>
          {items.map((item) => (
            <div key={item.kind === "solution" ? `s:${item.id}` : `p:${item.key}`} className="contents">
              {cardOf(item, props)}
            </div>
          ))}
        </ProjectsGrid>
      ) : (
        <NoFavorites />
      )}
    </>
  );
}
