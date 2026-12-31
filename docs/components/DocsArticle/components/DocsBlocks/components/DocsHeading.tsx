"use client";

import type { DocBlock } from "../../../../../types/doc-tree.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";
import { DocsInlines } from "./DocsInlines.tsx";

/** A heading with its anchor link; the page title (level 1) has none. */
export function DocsHeading({ heading }: { heading: Extract<DocBlock, { type: "heading" }> }) {
  const {
    looks,
    i18n: { t },
  } = useDocsHost();
  const Tag = `h${Math.min(Math.max(heading.depth, 1), 6)}` as "h1";

  if (heading.depth === 1) {
    return (
      <Tag>
        <DocsInlines items={heading.children} />
      </Tag>
    );
  }

  return (
    <Tag id={heading.id}>
      <DocsInlines items={heading.children} />
      <a className={looks.anchor} href={`#${heading.id}`} aria-label={t("page.sectionLink")}>
        #
      </a>
    </Tag>
  );
}
