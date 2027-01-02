"use client";

import type { ReactNode } from "react";
import type { DocInline } from "../../../../../types/doc-tree.ts";
import { InOrder } from "../../../../InOrder.tsx";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

/** Inline content: text, emphasis, code, links and line breaks. */
export function DocsInlines({ items }: { items: readonly DocInline[] }): ReactNode {
  const { links, Link } = useDocsHost();

  return (
    <InOrder of={items}>
      {(item) => {
        switch (item.type) {
          case "text":
            return item.text;
          case "code":
            return <code>{item.text}</code>;
          case "br":
            return <br />;
          case "link": {
            const href = links.href(item.target);
            const children = <DocsInlines items={item.children} />;

            return "page" in item.target || "hash" in item.target ? (
              <Link href={href}>{children}</Link>
            ) : (
              <a href={href}>{children}</a>
            );
          }
          default: {
            const Tag = item.type;

            return (
              <Tag>
                <DocsInlines items={item.children} />
              </Tag>
            );
          }
        }
      }}
    </InOrder>
  );
}
