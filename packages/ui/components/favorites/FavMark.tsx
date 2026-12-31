"use client";

import { BookmarkFilled } from "@/lib/icons";
import { useFavorites } from "./lib/use-favorites";
import { useI18n } from "#i18n";

/** Small filled bookmark on a project chip of a solution card when that project is a favorite. */
export function FavMark({ projectKey }: { projectKey: string }) {
  const { t } = useI18n();

  if (!useFavorites().projects.includes(projectKey)) {
    return null;
  }

  return (
    <span className="inline-flex text-accent" title={t("favorites.favorite")}>
      <BookmarkFilled className="size-[11px]" aria-hidden />
      <span className="sr-only">{t("favorites.spoken")}</span>
    </span>
  );
}
