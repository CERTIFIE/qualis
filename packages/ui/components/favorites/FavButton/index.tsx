"use client";

import { Bookmark, BookmarkFilled } from "@/lib/icons";
import { ClassNames } from "@/lib/class-names";
import { FavoritesStorage } from "@/lib/favorites-storage";
import type { FavButtonProps } from "./types/fav-button-props";
import { useFavorites } from "../lib/use-favorites";
import { useI18n } from "#i18n";

/** Bookmark toggle of a project or a solution. */
export function FavButton({ kind, id, name, inline }: FavButtonProps) {
  const { t } = useI18n();
  const on = useFavorites()[kind].includes(id);
  const Icon = on ? BookmarkFilled : Bookmark;

  return (
    <button
      type="button"
      className={ClassNames.join(
        "inline-grid flex-none cursor-pointer place-items-center rounded-lg border border-transparent text-faint",
        "hover:border-line hover:bg-soft hover:text-fg focus-visible:outline-offset-1 aria-pressed:text-accent",
        // On a card: centred on the first line of its heading, outside its link.
        inline
          ? "size-[30px] [&_svg]:size-[18px]"
          : "absolute top-[13px] right-3.5 z-2 size-8 phone:right-2.5 [&_svg]:size-[17px]",
      )}
      aria-pressed={on}
      aria-label={t(on ? "favorites.removeName" : "favorites.addName", { name })}
      title={t(on ? "favorites.remove" : "favorites.add")}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        FavoritesStorage.toggle(kind, id);
      }}
    >
      <Icon aria-hidden />
    </button>
  );
}
