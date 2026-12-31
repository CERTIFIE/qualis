"use client";

import type { ReactNode } from "react";
import type { DocInline } from "../../../../../types/doc-tree.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

/** Inline content: text, emphasis, code, links and line breaks. */
export function DocsInlines({ items }: { items: readonly DocInline[] }): ReactNode {
  const { links, Link } = useDocsHost();

  return items.map((item, i) => {
    switch (item.type) {
      case "text":
        return item.text;
      case "code":
        return <code key={i}>{item.text}</code>;
      case "br":
        return <br key={i} />;
      case "link": {
        const href = links.href(item.target);
        const children = <DocsInlines items={item.children} />;

        return "page" in item.target || "hash" in item.target ? (
          <Link key={i} href={href}>
            {children}
          </Link>
        ) : (
          <a key={i} href={href}>
            {children}
          </a>
        );
      }
      default: {
        const Tag = item.type;

        return (
          <Tag key={i}>
            <DocsInlines items={item.children} />
          </Tag>
        );
      }
    }
  });
}
