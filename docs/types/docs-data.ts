import type { DocBlock } from "./doc-tree.ts";

/** An entry of "On this page". */
export interface DocsTocEntry {
  id: string;
  depth: number;
  text: string;
}

/** A neighbour page, for the previous and next links. */
export interface DocsPageLink {
  slug: string;
  title: string;
}

/** A page of the documentation, as both hosts render it. */
export interface DocsPage {
  slug: string;
  title: string;
  description: string;
  /** The navigation group the page belongs to ("Get started", "Rules"…). */
  group: string;
  blocks: DocBlock[];
  toc: DocsTocEntry[];
  /** Wide pages (the rule catalog) use the full width of the content column. */
  wide: boolean;
  prev: DocsPageLink | null;
  next: DocsPageLink | null;
  /** The page's Markdown, for "Copy MD"; empty for generated pages without one. */
  markdown: string;
  /** Where the page's source can be read, or null. */
  source: string | null;
  /** Set when the page is not a translation of the present English page: shown in English, or of an earlier one. */
  translation?: "missing" | "outdated";
}

export interface DocsNavGroup {
  title: string;
  /** Name of the group's icon (see DocsSidebar). */
  icon: string;
  items: DocsPageLink[];
}

/** The navigation of the documentation and what the hosts show around it. */
export interface DocsNav {
  version: string;
  /** "1.2.0", "1.3.0-beta.1" or "dev". */
  versionLabel: string;
  groups: DocsNavGroup[];
  /** Links of the header of the website: slug, title and the groups that make the link current. */
  top: Array<{ slug: string; title: string; groups: string[] }>;
  repositoryUrl: string;
  /** Address of the website, where the UI links its files (the JSON Schemas). */
  siteUrl: string;
  releaseUrl: string;
  /** The stable documentation, linked from a beta build; null otherwise. */
  stableUrl: string | null;
}

/** An entry of the search index: a page or a rule. */
export interface DocsSearchEntry {
  kind: "page" | "rule";
  section: string;
  title: string;
  slug: string;
  text: string;
}
