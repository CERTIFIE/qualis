/** The media queries of the width, which jsdom does not have. */
export class Screen {
  /** `matchMedia` on a screen of a width: only `(max-width: …px)` can match. */
  static ofWidth(width: number) {
    return (query: string) => {
      const limit = /max-width: (\d+)px/.exec(query)?.[1];

      return {
        matches: limit !== undefined && width <= Number(limit),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };
    };
  }
}
