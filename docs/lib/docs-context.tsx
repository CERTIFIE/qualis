"use client";

import { createContext, useContext } from "react";
import type { DocsHost } from "../types/docs-host.ts";
import type { DocsLinkProps } from "../types/docs-link-props.ts";

/** The link of the website: a plain `<a>`. */
export function AnchorLink({ href, className, children, "aria-current": current }: DocsLinkProps) {
  return (
    <a href={href} className={className} aria-current={current}>
      {children}
    </a>
  );
}

/** The host of the documentation components: the website or the web UI. */
export const DocsHostContext = createContext<DocsHost | null>(null);

/** The host of the component that calls it. */
export function useDocsHost(): DocsHost {
  const host = useContext(DocsHostContext);

  if (!host) {
    throw new Error("The documentation is shown inside a DocsHostContext");
  }

  return host;
}
