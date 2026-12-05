"use client";

import { useTranslations } from "next-intl";
import { Bookmark, BookmarkFilled } from "@/components/icons";
import { toggleFavorite, type Favorites } from "@/lib/favorites";
import { useFavorites, write, FAVORITES_KEY, favoritesSnapshot } from "@/components/favorites/useFavorites";

/** Bookmark toggle of a project or a solution. */
export function FavButton({ kind, id, name, inline }: { kind: keyof Favorites; id: string; name: string; inline?: boolean }) {
  const t = useTranslations("favorites");
  const favs = useFavorites();
  const on = favs[kind].includes(id);
  const Icon = on ? BookmarkFilled : Bookmark;

  return (
    <button
      type="button"
      className={`fav-btn${inline ? " inline" : ""}`}
      aria-pressed={on}
      aria-label={on ? t("removeNamed", { name }) : t("addNamed", { name })}
      title={on ? t("removeTitle") : t("addTitle")}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        write(FAVORITES_KEY, JSON.stringify(toggleFavorite(favoritesSnapshot(), kind, id)));
      }}
    >
      <Icon aria-hidden />
    </button>
  );
}
