import type { Favorites } from "@/types/favorites";
import { FavoritesList } from "./favorites-list";
import type { ProjectsView } from "./projects-listing";

/**
 * Favorites and the All / Favorites choice, kept in this browser's localStorage (the UI has no users). Storage can be
 * unavailable (private windows, blocked site data): what is written then lasts until the page is reloaded.
 */
export class FavoritesStorage {
  private static readonly FAVORITES = "qualis:favorites";
  private static readonly VIEW = "qualis:projects-view";
  /** Values written, for when the storage is unavailable. */
  private static readonly memory = new Map<string, string>();
  private static readonly listeners = new Set<() => void>();
  /** The favorites last read: the same object while the text stays the same, as useSyncExternalStore needs. */
  private static cached: { text: string | null; favorites: Favorites } = { text: null, favorites: FavoritesList.NONE };

  /** Calls the listener at every change, also one made in another tab; the result stops it. */
  static subscribe(this: void, listener: () => void): () => void {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FavoritesStorage.FAVORITES || e.key === FavoritesStorage.VIEW) {
        listener();
      }
    };

    FavoritesStorage.listeners.add(listener);
    window.addEventListener("storage", onStorage);

    return () => {
      FavoritesStorage.listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  static favorites(this: void): Favorites {
    const text = FavoritesStorage.read(FavoritesStorage.FAVORITES);

    if (text !== FavoritesStorage.cached.text) {
      FavoritesStorage.cached = { text, favorites: FavoritesList.parse(text) };
    }

    return FavoritesStorage.cached.favorites;
  }

  static view(this: void): ProjectsView {
    return FavoritesStorage.read(FavoritesStorage.VIEW) === "favorites" ? "favorites" : "all";
  }

  static toggle(kind: keyof Favorites, id: string): void {
    const favorites = FavoritesList.toggle(FavoritesStorage.favorites(), kind, id);

    FavoritesStorage.write(FavoritesStorage.FAVORITES, JSON.stringify(favorites));
  }

  static show(view: ProjectsView): void {
    FavoritesStorage.write(FavoritesStorage.VIEW, view);
  }

  private static read(key: string): string | null {
    let stored: string | null = null;

    try {
      stored = window.localStorage.getItem(key);
    } catch {
      // Storage unavailable: only what this page wrote is known.
    }

    return stored ?? FavoritesStorage.memory.get(key) ?? null;
  }

  private static write(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage unavailable: the change lasts until the page is reloaded.
    }

    FavoritesStorage.memory.set(key, value);
    FavoritesStorage.listeners.forEach((listener) => listener());
  }
}
