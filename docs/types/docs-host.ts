import type { ComponentType } from "react";
import type { DocLinks } from "../lib/doc-links.ts";
import type { DocsI18n } from "../lib/docs-i18n.ts";
import type { DocsLooks } from "./docs-looks.ts";
import type { DocsLinkProps } from "./docs-link-props.ts";

/** What the host of the documentation gives its components: how it writes links, its link component, its look and its language. */
export interface DocsHost {
  links: DocLinks;
  Link: ComponentType<DocsLinkProps>;
  looks: DocsLooks;
  i18n: DocsI18n;
}
