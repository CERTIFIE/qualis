import type { ReactNode } from "react";
import type { DocBlock } from "../../../../../types/doc-tree.ts";
import { DocsInlines } from "./DocsInlines.tsx";

/**
 * A bulleted, numbered or task list. In a tight list the paragraphs of an item show their text without a paragraph,
 * as Markdown renders them; `blocks` renders the rest.
 */
export function DocsList({
  list,
  blocks,
}: {
  list: Extract<DocBlock, { type: "list" }>;
  blocks: (items: readonly DocBlock[]) => ReactNode;
}) {
  const items = list.items.map((item, i) => {
    const check = list.checks[i];

    return (
      <li key={i}>
        {check !== null && check !== undefined && (
          <>
            <input type="checkbox" checked={check} disabled readOnly />{" "}
          </>
        )}
        {list.loose
          ? blocks(item)
          : item.map((b, j) => (b.type === "paragraph" ? <DocsInlines key={j} items={b.children} /> : blocks([b])))}
      </li>
    );
  });

  return list.ordered ? <ol start={list.start === 1 ? undefined : list.start}>{items}</ol> : <ul>{items}</ul>;
}
