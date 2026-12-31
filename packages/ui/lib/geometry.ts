import type { CSSProperties } from "react";

/**
 * The one place where the UI writes inline styles: sizes and positions computed from the data (the width of a bar, the
 * place of a point), which no class can know. Everything else is a class. Used as `<i {...Geometry.of({ width })} />`.
 */
export class Geometry {
  static of(box: Pick<CSSProperties, "left" | "right" | "top" | "width" | "height" | "flex" | "transform">): {
    style: CSSProperties;
  } {
    return { style: box };
  }

  /** A percentage as a CSS length, kept between 0 and 100. */
  static percent(value: number): string {
    return `${Math.min(100, Math.max(0, value))}%`;
  }
}
