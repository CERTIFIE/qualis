"use client";

import { type ReactNode } from "react";
import { Bookmark } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { projectsPageItems, type PageProject, type PageSolution, type ProjectsView } from "@/lib/favorites";
import { useFavorites, useView, write, VIEW_KEY, FAVORITES_TIP } from "@/components/favorites/useFavorites";

/**
 * The cards of the Projects page with the All / Favorites switch. Cards are rendered on the server and picked here:
 * `flatCards` are the projects of a solution as shown alone in Favorites (with their "in <solution>" hint).
 */
export function ProjectsBrowser({
  solutions,
  projects,
  solutionCards,
  projectCards,
  flatCards,
}: {
  solutions: PageSolution[];
  projects: PageProject[];
  solutionCards: Record<string, ReactNode>;
  projectCards: Record<string, ReactNode>;
  flatCards: Record<string, ReactNode>;
}) {
  const favs = useFavorites();
  const view = useView();
  const all = projectsPageItems("all", solutions, projects, favs);
  const favorites = projectsPageItems("favorites", solutions, projects, favs);
  const items = view === "favorites" ? favorites : all;
  const setView = (v: ProjectsView) => write(VIEW_KEY, v);

  return (
    <>
      <div className="section-title">
        <h2>{view === "favorites" ? "Favorites" : "All projects"}</h2>
        <div className="st-tools">
          <div className="seg pview" role="group" aria-label="Show">
            <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>
              All<span className="count">{all.length}</span>
            </button>
            <button type="button" aria-pressed={view === "favorites"} onClick={() => setView("favorites")} title={FAVORITES_TIP}>
              <Bookmark aria-hidden />
              Favorites<span className="count">{favorites.length}</span>
            </button>
          </div>
          <span className="eyebrow m-0 hide-sm">Sorted by latest analysis</span>
        </div>
      </div>
      {view === "favorites" && items.length > 0 && (
        <div className="fav-note">
          <Bookmark aria-hidden />
          <span>Saved in this browser only. A favorite solution shows as a whole; a favorite project of another solution shows on its own.</span>
        </div>
      )}
      {items.length ? (
        <div className="pgrid">
          {items.map((item) =>
            item.kind === "solution" ? (
              <div key={`s:${item.id}`} className="contents">
                {solutionCards[item.id]}
              </div>
            ) : (
              <div key={`p:${item.key}`} className="contents">
                {item.inSolution ? flatCards[item.key] : projectCards[item.key]}
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="card">
          <Empty icon={Bookmark} title="No favorites yet">
            Use the bookmark on a project or solution card to keep it here. Favorites are saved in <b>this browser only</b>: Qualis has no user accounts, so other browsers and people keep their own.
          </Empty>
          <div className="flex justify-center px-5 pb-6">
            <button type="button" className="btn" onClick={() => setView("all")}>
              Show all projects
            </button>
          </div>
        </div>
      )}
    </>
  );
}
