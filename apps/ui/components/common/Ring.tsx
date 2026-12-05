import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export function Ring({ pct, size = 124, stroke = 8, color = "var(--accent)", center, label, small }: { pct: number | null; size?: number; stroke?: number; color?: string; center: ReactNode; label: string; small?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = pct === null ? 0 : Math.max(0, Math.min(100, pct));

  return (
    <div className={cx("donut", small && "donut-sm")} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        {p > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${Math.max(0.01, (c * p) / 100).toFixed(2)} ${c.toFixed(2)}`} />}
      </svg>
      <div className="c">
        <div>{center}</div>
      </div>
    </div>
  );
}
