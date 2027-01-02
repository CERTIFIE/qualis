"use client";

import type { DocInline } from "../../../../../types/doc-tree.ts";
import { InOrder } from "../../../../InOrder.tsx";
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
            <InOrder of={header}>
              {(cell) => (
                <th>
                  <DocsInlines items={cell} />
                </th>
              )}
            </InOrder>
          </tr>
        </thead>
        <tbody>
          <InOrder of={rows}>
            {(row) => (
              <tr>
                <InOrder of={row}>
                  {(cell) => (
                    <td>
                      <DocsInlines items={cell} />
                    </td>
                  )}
                </InOrder>
              </tr>
            )}
          </InOrder>
        </tbody>
      </table>
    </div>
  );
}
