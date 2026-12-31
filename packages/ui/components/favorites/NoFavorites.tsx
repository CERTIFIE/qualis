import { Card } from "@/components/shared/Card";
import { Looks } from "@/components/shared/lib/looks";
import { Bookmark } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { FavoritesStorage } from "@/lib/favorites-storage";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The Favorites view with nothing in it. */
export function NoFavorites() {
  const { t } = useI18n();

  return (
    <Card>
      <Empty icon={Bookmark} title={t("favorites.none")}>
        <Rich message="favorites.hint" />
      </Empty>
      <div className="flex justify-center px-5 pb-6">
        <button type="button" className={Looks.BUTTON} onClick={() => FavoritesStorage.show("all")}>
          {t("favorites.showAll")}
        </button>
      </div>
    </Card>
  );
}
