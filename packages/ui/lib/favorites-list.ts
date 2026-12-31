import type { Favorites } from "@/types/favorites";

/** Reads and changes the stored favorites; it does not touch the storage. */
export class FavoritesList {
  static readonly NONE: Favorites = { projects: [], solutions: [] };

  /** Reads the stored value; anything unexpected counts as no favorites. */
  static parse(text: string | null | undefined): Favorites {
    if (!text) {
      return FavoritesList.NONE;
    }

    try {
      const data = JSON.parse(text) as Partial<Record<keyof Favorites, unknown>> | null;

      return { projects: FavoritesList.strings(data?.projects), solutions: FavoritesList.strings(data?.solutions) };
    } catch {
      return FavoritesList.NONE;
    }
  }

  static toggle(favorites: Favorites, kind: keyof Favorites, id: string): Favorites {
    const list = favorites[kind];

    return { ...favorites, [kind]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
  }

  private static strings(value: unknown): string[] {
    return Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === "string"))] : [];
  }
}
