import type { ReactNode } from "react";
import type { DocBlock } from "../../../../types/doc-tree.ts";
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

  return blocks.map((block, key) => {
    switch (block.type) {
      case "heading":
        return <DocsHeading key={key} heading={block} />;
      case "paragraph":
        return (
          <p key={key}>
            <DocsInlines items={block.children} />
          </p>
        );
      case "list":
        return <DocsList key={key} list={block} blocks={render} />;
      case "code":
        return <DocsCode key={key} title={block.title} panels={block.panels} />;
      case "table":
        return <DocsTable key={key} header={block.header} rows={block.rows} />;
      case "callout":
        return (
          <DocsCallout key={key} kind={block.kind}>
            {render(block.children)}
          </DocsCallout>
        );
      case "quote":
        return <blockquote key={key}>{render(block.children)}</blockquote>;
      case "rule":
        return <hr key={key} />;
      case "features":
        return <DocsFeatures key={key} items={block.items} />;
      case "badges":
        return <DocsBadges key={key} items={block.items} />;
      default:
        return <DocsCatalog key={key} catalog={block} />;
    }
  });
}
