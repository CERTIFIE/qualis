import type { DocsLooks } from "@docs/types/docs-looks.ts";
import { ClassNames } from "@/lib/class-names";

/** The documentation as the app draws it, with its rounded corners, its smooth motion and its light theme. */
export class DocsAppLooks {
  private static readonly LABEL = "font-mono text-[11px] tracking-label text-faint uppercase";
  private static readonly PROSE = ClassNames.join(
    "mt-7 text-[15px] leading-[1.75] text-fg [&>*+*]:mt-4",
    "[&_h2]:mt-10 [&_h2]:scroll-mt-20 [&_h2]:border-t [&_h2]:border-line [&_h2]:pt-8 [&_h2]:text-[20px] [&_h2]:font-medium [&_h2]:tracking-[-0.01em]",
    "[&_h3]:mt-8 [&_h3]:scroll-mt-20 [&_h3]:text-[16px] [&_h3]:font-medium",
    "[&_li:not(.not-prose_*)]:text-muted [&_p:not(.not-prose_*)]:text-muted [&_strong]:font-medium [&_strong]:text-fg",
    "[&_a:not(.not-prose_*)]:text-fg [&_a:not(.not-prose_*)]:underline [&_a:not(.not-prose_*)]:decoration-line-strong [&_a:not(.not-prose_*)]:underline-offset-4 [&_a:not(.not-prose_*)]:transition-[text-decoration-color] [&_a:not(.not-prose_*)]:hover:decoration-fg",
    "[&_ul:not(.not-prose_*)]:list-disc [&_ul:not(.not-prose_*)]:pl-5 [&_ol:not(.not-prose_*)]:list-decimal [&_ol:not(.not-prose_*)]:pl-5 [&_li]:marker:text-faint [&_li+li]:mt-1.5",
    "[&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:border [&_:not(pre)>code]:break-words [&_:not(pre)>code]:border-line [&_:not(pre)>code]:bg-soft [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:text-[0.85em] [&_:not(pre)>code]:text-fg",
    "[&_hr]:my-10 [&_hr]:border-line",
  );
  private static readonly TABLE = ClassNames.join(
    "overflow-x-auto rounded-card border border-line bg-bg [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[13.5px]",
    "[&_th]:border-b [&_th]:border-line [&_th]:bg-soft [&_th]:px-3 [&_th]:py-2 [&_th]:font-mono [&_th]:text-[11px] [&_th]:font-normal [&_th]:tracking-[0.06em] [&_th]:text-muted [&_th]:uppercase",
    "[&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_td]:text-muted [&_td_a]:wrap-anywhere [&_tr:last-child_td]:border-b-0",
  );
  private static readonly CALLOUT = "flex gap-3 rounded-md border border-l-2 border-line px-4 py-3 text-[14px]";
  private static readonly FIELD = "h-9 rounded-md border border-line bg-bg text-[13px] text-fg";
  private static readonly PAGER_LINK =
    "flex flex-col gap-1 rounded-card border border-line bg-bg px-4 py-3 text-[14px] transition-[border-color,background-color] hover:border-line-strong hover:bg-soft";
  private static readonly NAV_LINK =
    "relative z-1 block rounded-lg py-[5px] pr-2.5 pl-[34px] text-[13.5px] text-muted transition-[color] hover:text-fg aria-[current=page]:font-medium aria-[current=page]:text-fg";
  private static readonly TOC_LINK =
    "block py-1 text-[12.5px] text-faint transition-[color] hover:text-fg data-active:text-fg";

  static readonly ALL: DocsLooks = {
    article: "max-w-[760px] min-w-0 group-data-wide/page:max-w-none",
    head: "",
    group: `${DocsAppLooks.LABEL} block`,
    copyPage: "",
    title: "mt-1.5 text-[30px] leading-[1.2] font-medium tracking-[-0.01em] docs-narrow:text-[24px]",
    lead: "mt-2 text-[16px] text-muted",
    prose: DocsAppLooks.PROSE,
    anchor: "ml-2 opacity-0 [h2:hover>&]:opacity-100 [h3:hover>&]:opacity-100",
    table: DocsAppLooks.TABLE,
    callout: {
      note: `${DocsAppLooks.CALLOUT} border-l-accent bg-accent-soft/40`,
      tip: `${DocsAppLooks.CALLOUT} border-l-good`,
      warning: `${DocsAppLooks.CALLOUT} border-l-warning`,
    },
    calloutIcon: "mt-1 inline-block size-4 shrink-0 text-faint",
    calloutBody: "[&>*+*]:mt-2",
    code: "overflow-hidden rounded-card border border-line bg-code",
    codeHead: "flex items-center border-b border-line bg-soft",
    codeTitle:
      "px-3 py-1.5 font-mono text-[11px] text-faint data-[tone=danger]:text-danger data-[tone=success]:text-good",
    codeTab:
      "-mb-px cursor-pointer border-b border-transparent px-3 py-1.5 font-mono text-[11px] text-faint transition-[color,border-color] aria-selected:border-fg aria-selected:text-fg",
    codeCopy:
      "ml-auto flex cursor-pointer items-center gap-1 px-3 py-1.5 font-mono text-[11px] text-faint uppercase transition-[color] hover:text-fg [&_svg]:size-3.5",
    codeText: "overflow-x-auto px-4 py-3 text-[13px] leading-[1.6] text-fg",
    badges: "flex flex-wrap gap-1.5",
    badge:
      "inline-flex items-center gap-1 rounded-sm border border-line-strong px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.06em] text-muted uppercase data-[tone=accent]:border-accent/50 data-[tone=accent]:text-accent data-[tone=danger]:border-danger/50 data-[tone=danger]:text-danger data-[tone=strong]:text-fg data-[tone=warning]:border-warning/50 data-[tone=warning]:text-warning",
    features: "grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3",
    feature: "bg-bg p-4",
    featureTitle: "text-[14px] font-medium",
    featureText: "mt-1 text-[13.5px] leading-6 text-muted",
    filters: "grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]",
    filter: "flex flex-col gap-1",
    filterLabel: DocsAppLooks.LABEL,
    filterInput: `${DocsAppLooks.FIELD} px-3 outline-none placeholder:text-faint focus:border-line-strong`,
    filterSelect: `${DocsAppLooks.FIELD} px-2`,
    ruleCount: "mt-4 text-[13px] text-faint",
    rules: "mt-2 border-b border-line",
    rule: "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-line px-3 py-2.5 hover:bg-soft sm:grid-cols-[minmax(0,1fr)_9.5rem_5rem]",
    ruleText: "min-w-0 leading-snug",
    ruleId: "block font-mono text-[12.5px] break-all text-fg",
    ruleName: "block text-[13.5px] text-muted",
    ruleType: "self-center",
    ruleSeverity: "hidden self-center text-[13px] text-muted sm:block",
    pager: "mt-12 grid grid-cols-[1fr_1fr] gap-3",
    previous: DocsAppLooks.PAGER_LINK,
    next: `${DocsAppLooks.PAGER_LINK} items-end text-right`,
    pagerLabel: `${DocsAppLooks.LABEL} inline-flex items-center gap-1 [&_svg]:size-3`,
    sidebar:
      "group/sidebar sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto [scrollbar-width:thin] docs-narrow:static docs-narrow:max-h-none docs-narrow:overflow-visible docs-narrow:rounded-card docs-narrow:border docs-narrow:border-line docs-narrow:bg-bg",
    sidebarButton:
      "flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 font-mono text-[11px] tracking-[0.08em] text-muted uppercase not-docs-narrow:hidden [&_svg]:size-3.5 [&_svg]:transition-[transform] [&_svg]:duration-(--dur) [&_svg]:ease-smooth motion-reduce:[&_svg]:transition-none group-data-open/sidebar:[&_svg]:transform-[rotate(180deg)]",
    sidebarFold:
      "grid grid-rows-[1fr] docs-narrow:grid-rows-[0fr] docs-narrow:transition-[grid-template-rows] docs-narrow:duration-(--dur) docs-narrow:ease-smooth docs-narrow:motion-reduce:transition-none docs-narrow:group-data-open/sidebar:grid-rows-[1fr]",
    sidebarList: "relative min-h-0 docs-narrow:overflow-hidden",
    sidebarIndicator:
      "absolute inset-x-0 top-0 rounded-lg border border-line bg-soft transition-[transform,height] duration-(--dur) ease-smooth motion-reduce:transition-none",
    version: `${DocsAppLooks.LABEL} mb-3.5 px-2.5 docs-narrow:pt-1.5`,
    stableLink: DocsAppLooks.NAV_LINK,
    navGroup: "mb-[18px]",
    navTitle: "flex items-center gap-2 px-2.5 py-1 text-[13px] font-medium [&_svg]:size-4 [&_svg]:text-faint",
    navLink: DocsAppLooks.NAV_LINK,
    toc: "sticky top-[72px] docs-column:hidden",
    tocTitle: `${DocsAppLooks.LABEL} mb-2.5`,
    tocList: "relative border-l border-line",
    tocIndicator:
      "absolute top-0 -left-px w-0.5 rounded-xs bg-fg transition-[transform,height] duration-(--dur) ease-smooth motion-reduce:transition-none",
    tocLink: `${DocsAppLooks.TOC_LINK} pl-3`,
    tocSubLink: `${DocsAppLooks.TOC_LINK} mt-1.5 pl-6`,
    hits: "absolute top-[calc(100%+8px)] right-0 z-50 w-[max(100%,340px)] origin-top-right animate-pop-in rounded-[14px] border border-line bg-bg/88 p-1.5 shadow-[0_12px_32px_rgb(20_20_15/0.14)] backdrop-blur-[18px] backdrop-saturate-[180%] motion-reduce:animate-none",
    hit: "flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-[9px] px-2.5 py-2 text-left transition-[background-color] duration-150 in-data-active:bg-soft",
    hitSection: "font-mono text-[10px] tracking-label text-faint uppercase",
    hitMain: "contents",
    hitTitle: "text-[13px] text-fg",
    hitText: "hidden",
  };
}
