import { ClassNames } from "@/lib/class-names";
import type { BadgeProps, BadgeTone } from "./types/badge-props";
import { Looks } from "./lib/looks";

const TONES: Readonly<Record<BadgeTone, string>> = {
  ok: "border-good/40 bg-good-soft text-good",
  fail: "border-danger/40 bg-danger-soft text-danger",
  warn: "border-warning/40 bg-warning-soft text-warning",
  faint: "border-line-strong text-faint",
  new: "border-accent bg-accent-soft text-accent",
};

/** A word or two in a small coloured box. */
export function Badge({ children, tone, title, className }: BadgeProps) {
  return (
    <span
      className={ClassNames.join(
        Looks.LABEL,
        "inline-flex items-center gap-1 rounded-sm border-[0.5px] px-[7px] py-0.5 text-[10px] leading-[1.6] whitespace-nowrap [&_svg]:size-3",
        TONES[tone],
        className,
      )}
      title={title}
    >
      {children}
    </span>
  );
}
