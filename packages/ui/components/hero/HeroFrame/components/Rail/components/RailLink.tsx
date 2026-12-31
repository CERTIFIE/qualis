import Link from "next/link";
import { ClassNames } from "@/lib/class-names";
import type { RailItem } from "../types/rail-item";
import { useI18n } from "#i18n";

/** A line of the rail; on a phone, a button of the bar at the bottom. */
export function RailLink({ item, className }: { item: RailItem; className?: string }) {
  const { format } = useI18n();
  const { icon: Icon, label, href, count, isCurrent } = item;

  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={ClassNames.join(
        "flex min-h-10 min-w-0 items-center gap-3 rounded-[10px] px-[11px] text-[14px] text-muted transition-[color,background-color] hover:bg-soft hover:text-fg aria-[current=page]:bg-accent-soft aria-[current=page]:font-medium aria-[current=page]:text-fg [&_svg]:size-[18px] [&_svg]:flex-none aria-[current=page]:[&_svg]:text-accent",
        "phone:min-h-12 phone:flex-auto phone:flex-col phone:justify-center phone:gap-0.5 phone:px-0 phone:text-[10px] phone:tracking-tight",
        className,
      )}
    >
      <Icon aria-hidden strokeWidth={1.75} />
      <span className="max-w-full truncate">{label}</span>
      {typeof count === "number" && (
        <span className="ml-auto font-mono text-[12.5px] text-faint phone:hidden">{format.integer(count)}</span>
      )}
    </Link>
  );
}
