import Link from "next/link";
import { ClassNames } from "@/lib/class-names";
import type { FacetOptionProps } from "./types/facet-option-props";
import { useI18n } from "#i18n";

/** A value to filter by, with how many issues it would show. */
export function FacetOption({ view, facet, value, count, title, children }: FacetOptionProps) {
  const { format } = useI18n();
  const isSelected = view.filters[facet].includes(value);

  return (
    <Link
      href={view.toggleLink(facet, value)}
      className={ClassNames.join(
        "flex items-center gap-2 rounded-r-md border-l border-transparent py-1 pr-2 pl-2.5 text-[13px] text-muted hover:text-fg aria-[current=true]:border-fg aria-[current=true]:bg-soft aria-[current=true]:text-fg",
        !count && !isSelected && "opacity-45",
      )}
      aria-current={isSelected ? "true" : undefined}
      title={title}
      scroll={false}
    >
      <span className="inline-flex min-w-0 items-center gap-[7px] truncate [&_svg]:size-[13px]">{children}</span>
      <span className="ml-auto font-mono text-[11px] text-faint tabular-nums">{format.integer(count)}</span>
    </Link>
  );
}
