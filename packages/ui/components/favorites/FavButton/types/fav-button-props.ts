import type { Favorites } from "@/types/favorites";

/** Props of FavButton. */
export interface FavButtonProps {
  kind: keyof Favorites;
  id: string;
  name: string;
  /** Next to a title, instead of in the corner of a card. */
  inline?: boolean;
}
