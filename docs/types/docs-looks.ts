import type { DocCalloutKind } from "./doc-tree.ts";

/**
 * The look of the documentation, as Tailwind classes: each host gives its own (site-looks.ts of docs/website and
 * docs-app-looks.ts of packages/ui), so that the components have the markup and the behaviour only.
 */
export interface DocsLooks {
  /** The page: its head (group and "Copy MD"), title, lead and content. */
  article: string;
  head: string;
  group: string;
  copyPage: string;
  title: string;
  lead: string;
  /** Around the content: also what headings, paragraphs, lists, links and code look like in it. */
  prose: string;
  anchor: string;
  /** Around a table: also what its cells look like. */
  table: string;
  callout: Readonly<Record<DocCalloutKind, string>>;
  calloutIcon: string;
  calloutBody: string;
  /** A block of code: its head with a title (toned by `data-tone`) or tabs, and its text. */
  code: string;
  codeHead: string;
  codeTitle: string;
  codeTab: string;
  codeCopy: string;
  codeText: string;
  /** Badges are toned by `data-tone`. */
  badges: string;
  badge: string;
  features: string;
  feature: string;
  featureTitle: string;
  featureText: string;
  /** The catalog of the rules: its filters, how many rules pass them, and a row for each. */
  filters: string;
  filter: string;
  filterLabel: string;
  filterInput: string;
  filterSelect: string;
  ruleCount: string;
  rules: string;
  rule: string;
  ruleText: string;
  ruleId: string;
  ruleName: string;
  ruleType: string;
  ruleSeverity: string;
  /** The links to the pages before and after. */
  pager: string;
  previous: string;
  next: string;
  pagerLabel: string;
  /** The navigation, `data-open` while the button of narrow screens shows it. */
  sidebar: string;
  sidebarButton: string;
  sidebarFold: string;
  sidebarList: string;
  sidebarIndicator: string;
  version: string;
  stableLink: string;
  navGroup: string;
  navTitle: string;
  navLink: string;
  /** "On this page"; the link of the section in view has `data-active`. */
  toc: string;
  tocTitle: string;
  tocList: string;
  tocIndicator: string;
  tocLink: string;
  tocSubLink: string;
  /** The results of a search; the one the keyboard has reached is in an item with `data-active`. */
  hits: string;
  hit: string;
  hitSection: string;
  hitMain: string;
  hitTitle: string;
  hitText: string;
}
