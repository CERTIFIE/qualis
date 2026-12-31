"use client";

import type { DocBadgeTone } from "../../../../../types/doc-tree.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

/** A row of badges, such as the facts at the top of a rule's page. */
export function DocsBadges({ items }: { items: ReadonlyArray<{ text: string; tone: DocBadgeTone }> }) {
  const { looks } = useDocsHost();

  return (
    <div className={`${looks.badges} not-prose`}>
      {items.map((item) => (
        <span key={item.text} className={looks.badge} data-tone={item.tone === "plain" ? undefined : item.tone}>
          {item.text}
        </span>
      ))}
    </div>
  );
}
