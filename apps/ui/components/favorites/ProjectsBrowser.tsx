"use client";

import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { Bookmark } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { rich } from "@/i18n/rich";
import { projectsPageItems, type PageProject, type PageSolution, type ProjectsView } from "@/lib/favorites";
import { useFavorites, useView, write, VIEW_KEY } from "@/components/favorites/useFavorites";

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
  const t = useTranslations("favorites");
  const favs = useFavorites();
  const view = useView();
  const all = projectsPageItems("all", solutions, projects, favs);
  const favorites = projectsPageItems("favorites", solutions, projects, favs);
  const items = view === "favorites" ? favorites : all;
  const setView = (v: ProjectsView) => write(VIEW_KEY, v);

  return (
    <>
      <div className="section-title">
        <h2>{view === "favorites" ? t("favorites") : t("allProjects")}</h2>
        <div className="st-tools">
          <div className="seg pview" role="group" aria-label={t("show")}>
            <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>
              {t("all")}<span className="count">{all.length}</span>
            </button>
            <button type="button" aria-pressed={view === "favorites"} onClick={() => setView("favorites")} title={t("tip")}>
              <Bookmark aria-hidden />
              {t("favorites")}<span className="count">{favorites.length}</span>
            </button>
          </div>
          <span className="eyebrow m-0 hide-sm">{t("sorted")}</span>
        </div>
      </div>
      {view === "favorites" && items.length > 0 && (
        <div className="fav-note">
          <Bookmark aria-hidden />
          <span>{t("note")}</span>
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
          <Empty icon={Bookmark} title={t("emptyTitle")}>
            {t.rich("empty", rich)}
          </Empty>
          <div className="flex justify-center px-5 pb-6">
            <button type="button" className="btn" onClick={() => setView("all")}>
              {t("showAll")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
