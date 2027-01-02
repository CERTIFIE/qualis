import type { ReactNode } from "react";
import type { DocBlock } from "../../../../types/doc-tree.ts";
import { InOrder } from "../../../InOrder.tsx";
import { DocsHeading } from "./components/DocsHeading.tsx";
import { DocsBadges } from "./components/DocsBadges.tsx";
import { DocsCallout } from "./components/DocsCallout.tsx";
import { DocsCatalog } from "./components/DocsCatalog.tsx";
import { DocsCode } from "./components/DocsCode.tsx";
import { DocsFeatures } from "./components/DocsFeatures.tsx";
import { DocsInlines } from "./components/DocsInlines.tsx";
import { DocsList } from "./components/DocsList.tsx";
import { DocsTable } from "./components/DocsTable.tsx";

/** The blocks of a page: the content both hosts show, in the same markup. */
export function DocsBlocks({ blocks }: { blocks: readonly DocBlock[] }): ReactNode {
  const render = (items: readonly DocBlock[]) => <DocsBlocks blocks={items} />;

  return (
    <InOrder of={blocks}>
      {(block) => {
        switch (block.type) {
          case "heading":
            return <DocsHeading heading={block} />;
          case "paragraph":
            return (
              <p>
                <DocsInlines items={block.children} />
              </p>
            );
          case "list":
            return <DocsList list={block} blocks={render} />;
          case "code":
            return <DocsCode title={block.title} panels={block.panels} />;
          case "table":
            return <DocsTable header={block.header} rows={block.rows} />;
          case "callout":
            return <DocsCallout kind={block.kind}>{render(block.children)}</DocsCallout>;
          case "quote":
            return <blockquote>{render(block.children)}</blockquote>;
          case "rule":
            return <hr />;
          case "features":
            return <DocsFeatures items={block.items} />;
          case "badges":
            return <DocsBadges items={block.items} />;
          default:
            return <DocsCatalog catalog={block} />;
        }
      }}
    </InOrder>
  );
}
