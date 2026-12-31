"use client";

import type { DocInline } from "../../../../../types/doc-tree.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";
import { DocsInlines } from "./DocsInlines.tsx";

/** A table of the documentation, scrolling sideways on narrow screens. */
export function DocsTable({ header, rows }: { header: readonly DocInline[][]; rows: readonly DocInline[][][] }) {
  const { looks } = useDocsHost();

  return (
    <div className={looks.table}>
      <table>
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={i}>
                <DocsInlines items={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i}>
                  <DocsInlines items={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
