import { ClassNames } from "@/lib/class-names";
import { Geometry } from "@/lib/geometry";
import type { RingProps } from "./types/ring-props";

/** A percentage as the drawn part of a circle, with its number in the middle. */
export function Ring({ pct, size = 124, stroke = 8, color = "var(--accent)", center, label, small }: RingProps) {
  const circle = { cx: size / 2, cy: size / 2, r: (size - stroke) / 2, fill: "none", strokeWidth: stroke };
  const length = 2 * Math.PI * circle.r;
  const p = Math.max(0, Math.min(100, pct ?? 0));

  return (
    <div className="relative inline-grid flex-none place-items-center" {...Geometry.of({ width: size, height: size })}>
      <span className="sr-only">{label}</span>
      <svg className="transform-[rotate(-90deg)]" width={size} height={size} aria-hidden>
        <circle {...circle} stroke="var(--line)" />
        {p > 0 && (
          <circle
            {...circle}
            stroke={color}
            strokeDasharray={`${Math.max(0.01, (length * p) / 100).toFixed(2)} ${length.toFixed(2)}`}
          />
        )}
      </svg>
      <div
        className={ClassNames.join(
          "absolute inset-0 grid place-items-center text-center leading-[1.15] [&_b]:font-normal [&_b]:tracking-[-0.03em] [&_b]:tabular-nums [&_small]:block [&_small]:font-mono [&_small]:tracking-[0.08em] [&_small]:text-faint [&_small]:uppercase",
          small ? "[&_b]:text-[13px] [&_small]:text-[8.5px]" : "[&_b]:text-[22px] [&_small]:text-[9.5px]",
        )}
      >
        <div>{center}</div>
      </div>
    </div>
  );
}
