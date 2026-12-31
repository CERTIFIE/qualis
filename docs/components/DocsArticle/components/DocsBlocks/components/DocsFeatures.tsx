"use client";

import { useDocsHost } from "../../../../../lib/docs-context.tsx";

/** A grid of features, each with a title and a sentence. */
export function DocsFeatures({ items }: { items: ReadonlyArray<{ title: string; text: string }> }) {
  const { looks } = useDocsHost();

  return (
    <div className={`${looks.features} not-prose`}>
      {items.map((item) => (
        <div key={item.title} className={looks.feature}>
          <div className={looks.featureTitle}>{item.title}</div>
          <p className={looks.featureText}>{item.text}</p>
        </div>
      ))}
    </div>
  );
}
