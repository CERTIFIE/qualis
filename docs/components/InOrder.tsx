import { createElement, Fragment, type ReactNode } from "react";

/**
 * Items that never change place, such as the words of a text: React tells them apart by their position, and they need
 * no key. A list that can be sorted, filtered or added to needs keys of its own instead.
 */
export function InOrder<Item>({
  of,
  children,
}: {
  of: readonly Item[];
  children: (item: Item, position: number) => ReactNode;
}) {
  return createElement(Fragment, null, ...of.map(children));
}
