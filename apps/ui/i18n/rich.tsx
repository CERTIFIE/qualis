import type { ReactNode } from "react";

/**
 * Tags shared by the rich messages of the dictionary: t.rich("key", { ...rich, name }) turns <code>, <b> and <i> in a
 * message into elements.
 */
export const rich = {
  code: (chunks: ReactNode) => <code>{chunks}</code>,
  mono: (chunks: ReactNode) => <code className="mono">{chunks}</code>,
  b: (chunks: ReactNode) => <b>{chunks}</b>,
  i: (chunks: ReactNode) => <i>{chunks}</i>,
};
