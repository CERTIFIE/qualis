// Shared by the server-rendered sparklines and the client charts.

/** Catmull-Rom through the points, as cubic Béziers: smooth, but through every value. */
export function smoothPath(p: Array<[number, number]>): string {
  if (!p.length) {
    return "";
  }

  let d = `M${p[0]![0].toFixed(1)},${p[0]![1].toFixed(1)}`;

  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i]!;
    const p1 = p[i]!;
    const p2 = p[i + 1]!;
    const p3 = p[i + 2] ?? p2;
    const t = 0.18;

    d += ` C${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }

  return d;
}

