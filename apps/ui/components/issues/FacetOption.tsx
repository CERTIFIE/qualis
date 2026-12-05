import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import type { FacetKey } from "@/lib/derive";
import { fInt } from "@/lib/format";
import type { IssuesView } from "@/lib/issues-view";

/** A value of a filter, with the number of issues left when it is picked. */
export function FacetOption({ view, facet, value, label, title }: { view: IssuesView; facet: FacetKey; value: string; label: ReactNode; title?: string | undefined }) {
  const n = view.counts[facet].get(value) ?? 0;
  const on = view.filters[facet].includes(value);

  return (
    <Link href={view.toggle(facet, value)} className={cx("fopt", !n && !on && "zero")} aria-current={on ? "true" : undefined} title={title} scroll={false}>
      <span className="lbl">{label}</span>
      <span className="n">{fInt(n)}</span>
    </Link>
  );
}
