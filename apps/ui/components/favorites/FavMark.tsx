"use client";

import { useTranslations } from "next-intl";
import { BookmarkFilled } from "@/components/icons";
import { useFavorites } from "@/components/favorites/useFavorites";

/** Small filled bookmark on a project chip of a solution card when that project is a favorite. */
export function FavMark({ projectKey }: { projectKey: string }) {
  const t = useTranslations("favorites");
  const favs = useFavorites();

  if (!favs.projects.includes(projectKey)) {
    return null;
  }

  return (
    <span className="mfav" title={t("favorite")}>
      <BookmarkFilled aria-hidden />
      <span className="sr-only">{t("favoriteLower")}</span>
    </span>
  );
}
