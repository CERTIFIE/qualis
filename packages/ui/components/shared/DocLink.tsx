import Link from "next/link";
import { ClassNames } from "@/lib/class-names";

/** A "?" next to a concept: opens its page of the documentation (/docs). */
export function DocLink({ href, label, isLarge }: { href: string; label: string; isLarge?: boolean }) {
  return (
    <Link
      href={href}
      className={ClassNames.join(
        "inline-grid place-items-center rounded-full border border-line-strong align-middle font-mono leading-none font-medium text-faint transition-[color,border-color,background-color] hover:border-accent hover:bg-accent-soft hover:text-accent",
        isLarge ? "size-[22px] text-[12px]" : "ml-2 size-[18px] text-[10.5px]",
      )}
      aria-label={label}
      title={label}
    >
      ?
    </Link>
  );
}
