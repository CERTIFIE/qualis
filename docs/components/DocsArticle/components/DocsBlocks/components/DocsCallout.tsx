"use client";

import { Info, Lightbulb, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { DocCalloutKind } from "../../../../../types/doc-tree.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

const ICONS: Readonly<Record<DocCalloutKind, LucideIcon>> = { note: Info, tip: Lightbulb, warning: TriangleAlert };

/** A note, a tip or a warning set apart from the text. */
export function DocsCallout({ kind, children }: { kind: DocCalloutKind; children: ReactNode }) {
  const { looks } = useDocsHost();
  const Icon = ICONS[kind];

  return (
    <div className={looks.callout[kind]}>
      <Icon aria-hidden className={looks.calloutIcon} />
      <div className={looks.calloutBody}>{children}</div>
    </div>
  );
}
