import type { DocsLooks } from "../../../../types/docs-looks.ts";

/** The element of a page, outside the blocks that bring a look of their own (`not-prose`). */
const PROSE = [
  "mt-8 text-[15px] leading-7 text-fg [&>*+*]:mt-4",
  "[&_h2]:mt-10 [&_h2]:scroll-mt-20 [&_h2]:border-t [&_h2]:border-line [&_h2]:pt-8 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:tracking-tight",
  "[&_h3]:mt-8 [&_h3]:scroll-mt-20 [&_h3]:text-base [&_h3]:font-medium",
  "[&_li:not(.not-prose_*)]:text-muted [&_p:not(.not-prose_*)]:text-muted [&_strong]:font-medium [&_strong]:text-fg",
  "[&_a:not(.not-prose_*)]:text-fg [&_a:not(.not-prose_*)]:underline [&_a:not(.not-prose_*)]:decoration-line-strong [&_a:not(.not-prose_*)]:underline-offset-4 [&_a:not(.not-prose_*)]:hover:decoration-fg",
  "[&_ul:not(.not-prose_*)]:list-disc [&_ul:not(.not-prose_*)]:space-y-1.5 [&_ul:not(.not-prose_*)]:pl-5 [&_ul:not(.not-prose_*)]:marker:text-faint",
  "[&_ol:not(.not-prose_*)]:list-decimal [&_ol:not(.not-prose_*)]:space-y-1.5 [&_ol:not(.not-prose_*)]:pl-5 [&_ol:not(.not-prose_*)]:marker:text-faint",
  "[&_:not(pre)>code]:border [&_:not(pre)>code]:break-words [&_:not(pre)>code]:border-line [&_:not(pre)>code]:bg-soft [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-px [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.85em] [&_:not(pre)>code]:text-fg",
  "[&_hr]:my-10 [&_hr]:border-line",
].join(" ");

const TABLE = [
  "overflow-x-auto border border-line [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[13.5px]",
  "[&_th]:border-b [&_th]:border-line [&_th]:bg-soft [&_th]:px-3 [&_th]:py-2 [&_th]:font-mono [&_th]:text-[11px] [&_th]:font-normal [&_th]:tracking-[0.06em] [&_th]:text-muted [&_th]:uppercase",
  "[&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_td]:text-muted [&_td_a]:break-words [&_tr:last-child_td]:border-b-0",
].join(" ");

const CALLOUT = "flex gap-3 border border-l-2 border-line px-4 py-3 text-[14px]";
const BADGE =
  "inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.06em] uppercase border-line-strong text-muted";
const NAV_LINK =
  "flex items-center border-l border-transparent py-1 pr-2 pl-7 text-[13.5px] text-muted hover:text-fg aria-[current=page]:border-fg aria-[current=page]:bg-soft aria-[current=page]:text-fg";
const PAGER_LINK = "block px-4 py-3 text-[14px] hover:bg-soft";
const TOC_LINK = "block py-1 text-[12.5px] text-faint hover:text-fg data-active:text-fg";

/** The documentation as the website draws it: square corners and hairlines, light or dark. */
export const SITE_LOOKS: DocsLooks = {
  article: "",
  head: "mb-3 flex items-center gap-2",
  group: "label text-faint",
  copyPage: `${BADGE} ml-auto hover:text-fg [&_svg]:size-3`,
  title: "text-[28px] font-medium tracking-tight sm:text-[32px]",
  lead: "mt-2 text-[16px] text-muted",
  prose: PROSE,
  anchor: "ml-2 opacity-0 transition-opacity [h2:hover>&]:opacity-100 [h3:hover>&]:opacity-100",
  table: TABLE,
  callout: {
    note: `${CALLOUT} border-l-accent bg-accent-soft/40`,
    tip: `${CALLOUT} border-l-success`,
    warning: `${CALLOUT} border-l-warning`,
  },
  calloutIcon: "icon mt-1 text-faint",
  calloutBody: "space-y-2",
  code: "overflow-hidden border border-line bg-soft",
  codeHead: "flex items-center border-b border-line",
  codeTitle:
    "px-3 py-1.5 font-mono text-[11px] text-faint data-[tone=danger]:text-danger data-[tone=success]:text-success",
  codeTab:
    "-mb-px border-b border-transparent px-3 py-1.5 font-mono text-[11px] text-faint hover:text-fg aria-selected:border-fg aria-selected:text-fg",
  codeCopy:
    "ml-auto flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] text-faint uppercase hover:text-fg [&_svg]:size-3.5",
  codeText: "overflow-x-auto px-4 py-3 font-mono text-[13px] leading-6 text-fg",
  badges: "flex flex-wrap gap-1.5",
  badge: `${BADGE} data-[tone=accent]:border-accent/50 data-[tone=accent]:text-accent data-[tone=danger]:border-danger/50 data-[tone=danger]:text-danger data-[tone=strong]:text-fg data-[tone=warning]:border-warning/50 data-[tone=warning]:text-warning`,
  features: "grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3",
  feature: "bg-bg p-4",
  featureTitle: "text-[14px] font-medium",
  featureText: "mt-1 text-[13.5px] leading-6 text-muted",
  filters: "grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]",
  filter: "flex flex-col gap-1",
  filterLabel: "label text-faint",
  filterInput:
    "h-9 border border-line bg-bg px-3 text-[13px] text-fg outline-none placeholder:text-faint focus:border-line-strong",
  filterSelect: "h-9 border border-line bg-bg px-2 text-[13px] text-fg",
  ruleCount: "mt-4 text-[13px] text-faint",
  rules: "mt-2 border-b border-line",
  rule: "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-line px-3 py-2.5 hover:bg-soft sm:grid-cols-[minmax(0,1fr)_9.5rem_5rem]",
  ruleText: "min-w-0 leading-snug",
  ruleId: "block font-mono text-[12.5px] break-all text-fg",
  ruleName: "block text-[13.5px] text-muted",
  ruleType: "self-center",
  ruleSeverity: "hidden self-center text-[13px] text-muted sm:block",
  pager: "mt-14 grid grid-cols-2 gap-px border border-line bg-line *:bg-bg",
  previous: PAGER_LINK,
  next: `${PAGER_LINK} text-right`,
  pagerLabel: "label block text-faint [&_svg]:hidden",
  sidebar: "",
  sidebarButton: "hidden",
  sidebarFold: "",
  sidebarList: "",
  sidebarIndicator: "hidden",
  version: "label mb-4 px-2 text-faint",
  stableLink: `${NAV_LINK} mb-4`,
  navGroup: "mb-5",
  navTitle:
    "flex items-center gap-2 px-2 py-1 text-[13px] font-medium [&_svg]:inline-block [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted",
  navLink: NAV_LINK,
  toc: "",
  tocTitle: "label mb-3 text-faint",
  tocList: "",
  tocIndicator: "hidden",
  tocLink: TOC_LINK,
  tocSubLink: `${TOC_LINK} pl-3`,
  hits: "",
  hit: "flex items-baseline gap-3 px-4 py-2.5 in-data-active:bg-soft",
  hitSection: "label w-24 shrink-0 truncate text-faint",
  hitMain: "min-w-0",
  hitTitle: "block truncate text-[14px] text-fg",
  hitText: "block truncate text-[12.5px] text-faint",
};
