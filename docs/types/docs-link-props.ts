import type { ReactNode } from "react";

/** Props of the link component a host gives the documentation: `<a>` on the website, next/link in the UI. */
export interface DocsLinkProps {
  href: string;
  className?: string;
  "aria-current"?: "page";
  children: ReactNode;
}
