// Page shell of the documentation site.
import { REPO_URL, CHANNEL, RELEASE_URL, SITE_URL, VERSION_LABEL } from "./settings.mjs";
import { NAV, TOP_NAV, ORDER, groupOf } from "./nav.mjs";
import { esc, icon } from "./html.mjs";

export function layout({ slug, title, description, body, toc = [], markdown = "", wide = false, source }) {
  const depth = slug.split("/").length - 1;
  const base = "../".repeat(depth);
  const href = (target) => `${base}${target}.html`;
  const group = groupOf(slug);
  const position = ORDER.findIndex((o) => o.slug === slug);
  const prev = position > 0 ? ORDER[position - 1] : undefined;
  const next = position >= 0 && position < ORDER.length - 1 ? ORDER[position + 1] : undefined;

  const sidebar = NAV.map(
    (g) => `<div class="mb-5">
      <div class="flex items-center gap-2 px-2 py-1 text-[13px] font-medium">${icon(g.icon, "icon text-muted")}${esc(g.title)}</div>
      ${g.items
        .map(([s, t]) => `<a class="nav-link" href="${href(s)}"${s === slug || (s !== "rules/index" && slug.startsWith(`${s}/`)) ? ' aria-current="page"' : ""}>${esc(t)}</a>`)
        .join("")}
    </div>`,
  ).join("");

  const topNav = TOP_NAV.map(([s, t, groups]) => {
    const active = s === slug || groups.includes(group) || (s === "report-format" && slug === s) || (s === "plugins" && slug === s);

    return `<a href="${href(s)}" class="label py-1 ${active ? "border-b border-fg text-fg" : "text-faint hover:text-fg"}">${t}</a>`;
  }).join("");

  const tocHtml = toc.filter((t) => t.depth >= 2).length
    ? `<div class="label mb-3 text-faint">On this page</div>${toc
      .filter((t) => t.depth >= 2)
      .map((t) => `<a class="toc-link ${t.depth === 3 ? "pl-3" : ""}" href="#${t.id}">${esc(t.text)}</a>`)
      .join("")}`
    : "";

  const pager =
    prev || next
      ? `<nav class="mt-14 grid grid-cols-2 gap-px border border-line bg-line" aria-label="Pagination">
        ${prev ? `<a href="${href(prev.slug)}" class="bg-bg px-4 py-3 hover:bg-soft"><div class="label text-faint">Previous</div><div class="text-[14px]">${esc(prev.title)}</div></a>` : `<span class="bg-bg"></span>`}
        ${next ? `<a href="${href(next.slug)}" class="bg-bg px-4 py-3 text-right hover:bg-soft"><div class="label text-faint">Next</div><div class="text-[14px]">${esc(next.title)}</div></a>` : `<span class="bg-bg"></span>`}
      </nav>`
      : "";

  return `<!doctype html>
<html lang="en" class="dark" data-base="${base}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Qualis</title>
<meta name="description" content="${esc(description ?? "")}">
<link rel="icon" href="${base}assets/logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/styles.css">
<script>try{if(localStorage.getItem("qualis-theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}</script>
</head>
<body class="min-h-screen font-sans">
<a href="#content" class="sr-only focus:not-sr-only focus:absolute focus:p-2">Skip to content</a>
<header class="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
  <div class="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 lg:px-6">
    <button type="button" class="text-muted lg:hidden" data-nav-toggle aria-controls="sidebar" aria-expanded="false" aria-label="Menu">${icon("menu-2", "size-5")}</button>
    <a href="${href("index")}" class="flex items-center gap-2" aria-label="Qualis home">${icon("shield-check", "size-6 text-accent")}<span class="font-mono text-[14px] font-medium uppercase tracking-[0.12em]">Qualis</span></a>
    <nav class="hidden items-center gap-5 md:flex" aria-label="Main">${topNav}</nav>
    <div class="ml-auto flex items-center gap-3">
      <a href="${RELEASE_URL}" class="label hidden text-faint hover:text-fg sm:inline">Download</a>
      <a href="${REPO_URL}" class="p-1.5 text-muted hover:text-fg" aria-label="Source code on GitHub">${icon("brand-github", "size-[18px]")}</a>
      <button type="button" data-search-open class="flex w-9 items-center gap-2 border border-line px-2.5 py-1.5 text-[13px] text-faint hover:border-line-strong sm:w-56" aria-label="Search">${icon("search", "icon")}<span class="hidden sm:inline">Search</span><span class="label ml-auto hidden sm:inline">⌘K</span></button>
      <button type="button" data-theme-toggle class="p-1.5 text-muted hover:text-fg" aria-label="Toggle theme">
        <span class="hidden dark:inline">${icon("sun", "size-[18px]")}</span><span class="dark:hidden">${icon("moon", "size-[18px]")}</span>
      </button>
    </div>
  </div>
</header>
<div class="mx-auto flex max-w-[1400px]">
  <aside id="sidebar" class="hidden w-full shrink-0 border-r border-line px-3 py-6 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:overflow-y-auto">
    <div class="label mb-4 px-2 text-faint">Version ${esc(VERSION_LABEL)}</div>
    ${CHANNEL === "beta" ? `<a class="nav-link mb-4" href="${SITE_URL}">Stable documentation</a>` : ""}
    ${sidebar}
  </aside>
  <main id="content" class="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
    <div class="mx-auto ${wide ? "max-w-5xl" : "max-w-3xl"}">
      <div class="mb-3 flex items-center gap-2">
        <span class="label text-faint">${esc(group)}</span>
        ${markdown ? `<button type="button" class="badge ml-auto hover:text-fg" data-copy-markdown>${icon("copy", "size-3")}<span class="copy-label">Copy MD</span></button>` : ""}
      </div>
      <h1 class="text-[28px] font-medium tracking-tight sm:text-[32px]">${esc(title)}</h1>
      ${description ? `<p class="mt-2 text-[16px] text-muted">${esc(description)}</p>` : ""}
      <div class="prose mt-8">${body}</div>
      ${pager}
      <footer class="mt-12 border-t border-line pt-6 text-[12.5px] text-faint">Qualis ${esc(VERSION_LABEL)} · <a class="hover:text-fg" href="${RELEASE_URL}">Download</a> · <a class="hover:text-fg" href="${source ?? REPO_URL}">${source ? "View source" : "Source code"}</a> · Apache-2.0 · Icons by Tabler (MIT)</footer>
    </div>
  </main>
  <aside class="hidden w-56 shrink-0 py-8 pr-6 xl:block"><div class="sticky top-22">${tocHtml}</div></aside>
</div>
<div id="search" class="fixed inset-0 z-50 hidden items-start justify-center bg-black/50 px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
  <div class="w-full max-w-xl border border-line-strong bg-bg">
    <div class="flex items-center gap-2 border-b border-line px-4">${icon("search", "icon text-faint")}<input id="search-input" class="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-faint" placeholder="Search pages and rules" autocomplete="off" spellcheck="false"><span class="label text-faint">Esc</span></div>
    <div id="search-results" class="max-h-[60vh] overflow-y-auto py-1"></div>
  </div>
</div>
${markdown ? `<script type="text/markdown" id="page-markdown">${markdown.replace(/<\/script/gi, "<\\/script")}</script>` : ""}
<script src="${base}assets/search-index.js"></script>
<script src="${base}assets/app.js"></script>
</body>
</html>
`;
}
