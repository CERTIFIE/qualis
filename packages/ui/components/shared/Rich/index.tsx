import type { ReactNode } from "react";
import { InOrder } from "@docs/components/InOrder.tsx";
import { useI18n } from "#i18n";
import type { RichProps } from "./types/rich-props";

/** How the tags that mean the same everywhere are drawn. */
const COMMON: RichProps["tags"] = {
  b: (text) => <b>{text}</b>,
  i: (text) => <i>{text}</i>,
  code: (text) => <code>{text}</code>,
};

/** A text of the dictionary with parts drawn in their own way: `<link>…</link>` in it by the `link` of `tags`. */
export function Rich({ message, params, tags }: RichProps): ReactNode {
  const { parts } = useI18n();
  const draw = { ...COMMON, ...tags };

  return <InOrder of={parts(message, params)}>{({ tag, text }) => (tag === null ? text : draw[tag]?.(text))}</InOrder>;
}
