"use client";

import { Bookmark, BookmarkFilled } from "@/components/icons";
import { toggleFavorite, type Favorites } from "@/lib/favorites";
import { useFavorites, write, FAVORITES_KEY, favoritesSnapshot } from "@/components/favorites/useFavorites";

/** Bookmark toggle of a project or a solution. */
export function FavButton({ kind, id, name, inline }: { kind: keyof Favorites; id: string; name: string; inline?: boolean }) {
  const favs = useFavorites();
  const on = favs[kind].includes(id);
  const Icon = on ? BookmarkFilled : Bookmark;

  return (
    <button
      type="button"
      className={`fav-btn${inline ? " inline" : ""}`}
      aria-pressed={on}
      aria-label={`${on ? "Remove" : "Add"} ${name} ${on ? "from" : "to"} favorites`}
      title={`${on ? "Remove from favorites" : "Add to favorites"} · saved in this browser`}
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
