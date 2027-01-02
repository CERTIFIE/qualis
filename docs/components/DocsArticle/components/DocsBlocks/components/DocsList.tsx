import { useId, type ReactNode } from "react";
import type { DocBlock } from "../../../../../types/doc-tree.ts";
import { InOrder } from "../../../../InOrder.tsx";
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
  const id = useId();
  const items = (
    <InOrder of={list.items}>
      {(item, i) => {
        const check = list.checks[i];
        const hasCheck = check !== null && check !== undefined;

        return (
          <li id={hasCheck ? `${id}-${i}` : undefined}>
            {hasCheck && (
              <>
                <input type="checkbox" aria-labelledby={`${id}-${i}`} checked={check} disabled readOnly />{" "}
              </>
            )}
            {list.loose ? (
              blocks(item)
            ) : (
              <InOrder of={item}>
                {(b) => (b.type === "paragraph" ? <DocsInlines items={b.children} /> : blocks([b]))}
              </InOrder>
            )}
          </li>
        );
      }}
    </InOrder>
  );

  return list.ordered ? <ol start={list.start === 1 ? undefined : list.start}>{items}</ol> : <ul>{items}</ul>;
}
