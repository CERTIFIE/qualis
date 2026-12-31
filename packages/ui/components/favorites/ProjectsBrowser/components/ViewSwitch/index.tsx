import { Count } from "@/components/shared/Count";
import { Looks } from "@/components/shared/lib/looks";
import { Segmented } from "@/components/shared/Segmented";
import { Bookmark } from "@/lib/icons";
import { FavoritesStorage } from "@/lib/favorites-storage";
import type { ViewSwitchProps } from "./types/view-switch-props";
import { useI18n } from "#i18n";

/** The All / Favorites switch of the Projects page. */
export function ViewSwitch({ view, counts }: ViewSwitchProps) {
  const { t } = useI18n();

  return (
    <Segmented label={t("favorites.show")}>
      <button
        type="button"
        className={Looks.SEGMENT}
        aria-pressed={view === "all"}
        onClick={() => FavoritesStorage.show("all")}
      >
        {t("favorites.all")}
        <Count className="ml-0.5">{counts.all}</Count>
      </button>
      <button
        type="button"
        className={Looks.SEGMENT}
        aria-pressed={view === "favorites"}
        onClick={() => FavoritesStorage.show("favorites")}
        title={t("favorites.onlyHere")}
      >
        <Bookmark className="size-3" aria-hidden />
        {t("favorites.favorites")}
        <Count className="ml-0.5">{counts.favorites}</Count>
      </button>
    </Segmented>
  );
}
