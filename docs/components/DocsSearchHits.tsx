"use client";

import type { DocsSearchEntry } from "../types/docs-data.ts";
import { useDocsHost } from "../lib/docs-context.tsx";

/** The results of a search of the documentation: section, title and the start of the text, the one the keyboard
 * reached marked. */
export function DocsSearchHits({
  id,
  hits,
  active,
}: {
  id: string;
  hits: readonly DocsSearchEntry[];
  /** The hit the keyboard has reached. */
  active: number;
}) {
  const { links, Link, looks } = useDocsHost();

  return (
    <ul className={looks.hits} id={id}>
      {hits.map((hit, i) => (
        <li key={hit.slug} data-active={i === active || undefined}>
          <Link href={links.page(hit.slug)} className={looks.hit}>
            <span className={looks.hitSection}>{hit.section}</span>
            <span className={looks.hitMain}>
              <span className={looks.hitTitle}>{hit.title}</span>
              <span className={looks.hitText}>{hit.text.slice(0, 120)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
