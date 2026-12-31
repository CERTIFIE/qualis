import type { Layout } from "@/types/layout";
import { CurrentTheme } from "../current-theme";
import type { Look } from "../theme";

/** The one place that chooses the layout. Each one is loaded only when it is shown. */
export class Layouts {
  private static readonly BY_LOOK: Readonly<Record<Look, () => Promise<Layout>>> = {
    read: async () => (await import("./read-layout")).ReadLayout.PARTS,
    hero: async () => (await import("./hero-layout")).HeroLayout.PARTS,
  };

  /** The layout of the theme of the request. */
  static async current(): Promise<Layout> {
    const { look } = await CurrentTheme.read();

    return Layouts.BY_LOOK[look]();
  }
}
