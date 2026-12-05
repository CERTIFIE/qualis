"use client";

import { useSyncExternalStore } from "react";
import { NO_FAVORITES, parseFavorites, type Favorites, type ProjectsView } from "@/lib/favorites";

// Favorites and the All / Favorites choice are kept in this browser's localStorage (the UI has no users). Storage
// can be unavailable (private windows, blocked site data): every access is guarded and the page then simply has no
// favorites. The server renders with no favorites; useSyncExternalStore switches to the stored ones after hydration.

export const FAVORITES_KEY = "qualis:favorites";

export const VIEW_KEY = "qualis:projects-view";

export const FAVORITES_TIP = "Favorites are saved in this browser only: Qualis has no user accounts.";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the change lasts until the page is reloaded.
  }

  memory.set(key, value);
  listeners.forEach((l) => l());
}

/** Values written while storage is unavailable, so the page still reacts. */
const memory = new Map<string, string>();

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES_KEY || e.key === VIEW_KEY) {
      listener();
    }
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

let cachedText: string | null | undefined;

let cachedFavorites: Favorites = NO_FAVORITES;

export function favoritesSnapshot(): Favorites {
  const text = read(FAVORITES_KEY) ?? memory.get(FAVORITES_KEY) ?? null;

  if (text !== cachedText) {
    cachedText = text;
    cachedFavorites = parseFavorites(text);
  }

  return cachedFavorites;
}

function viewSnapshot(): ProjectsView {
  return (read(VIEW_KEY) ?? memory.get(VIEW_KEY)) === "favorites" ? "favorites" : "all";
}

export function useFavorites(): Favorites {
  return useSyncExternalStore(subscribe, favoritesSnapshot, () => NO_FAVORITES);
}

export function useView(): ProjectsView {
  return useSyncExternalStore(subscribe, viewSnapshot, () => "all");
}
