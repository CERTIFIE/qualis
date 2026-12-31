import { useSyncExternalStore } from "react";
import type { Favorites } from "@/types/favorites";
import { FavoritesList } from "@/lib/favorites-list";
import { FavoritesStorage } from "@/lib/favorites-storage";

/** The favorites of this browser. The server renders with none; the stored ones follow after hydration. */
export function useFavorites(): Favorites {
  return useSyncExternalStore(FavoritesStorage.subscribe, FavoritesStorage.favorites, () => FavoritesList.NONE);
}
