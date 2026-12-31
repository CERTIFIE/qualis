type Point = [x: number, y: number];

/** The line of the trend charts. */
export class SmoothPath {
  /** How far the curve leans towards the neighbours of each point. */
  private static readonly TENSION = 0.18;

  /** Catmull-Rom through the points, as cubic Béziers (an SVG path): smooth, but through every value. */
  static through(points: readonly Point[]): string {
    const [first] = points;

    if (!first) {
      return "";
    }

    const curves = points.slice(1).map((to, i) => {
      const from = points[i] ?? to;
      const before = points[i - 1] ?? from;
      const after = points[i + 2] ?? to;

      return ` C${SmoothPath.lean(from, before, to, 1)} ${SmoothPath.lean(to, from, after, -1)} ${SmoothPath.write(to)}`;
    });

    return `M${SmoothPath.write(first)}${curves.join("")}`;
  }

  /** The control point of a curve at `at`, in the direction between its neighbours. */
  private static lean(at: Point, before: Point, after: Point, side: 1 | -1): string {
    const t = SmoothPath.TENSION * side;

    return SmoothPath.write([at[0] + (after[0] - before[0]) * t, at[1] + (after[1] - before[1]) * t]);
  }

  private static write([x, y]: Point): string {
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }
}
