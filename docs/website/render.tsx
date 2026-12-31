import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { QualisLogo } from "../components/QualisLogo.tsx";
import { Languages } from "@qualis/i18n";
import { DocLinks } from "../lib/doc-links.ts";
import { SitePage } from "./components/SitePage/index.tsx";
import type { SitePageProps } from "./types/site-page-props.ts";

/** Text for an HTML attribute or element. */
function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** The logo as an SVG file, in Qualis blue: the favicon of the website. */
export function renderLogo(): string {
  return renderToStaticMarkup(<QualisLogo color="#378ADD" />);
}

/** The page in every language that has it, for the search engines; English for the readers of any other. */
function alternates({ page, nav }: SitePageProps, languages: readonly string[]): string {
  const link = (hreflang: string, language: string) => {
    const address = `${nav.siteUrl}${DocLinks.folder(language)}${page.slug}.html`;

    return `<link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(address)}">\n`;
  };

  return languages.length > 1
    ? [...languages.map((code) => link(code, code)), link("x-default", Languages.ENGLISH.code)].join("")
    : "";
}

/**
 * A page of the website as an HTML document: rendered by React, with its data for the browser, which hydrates it
 * (assets/client.js, a classic script: browsers refuse modules on file:// pages). The theme is applied before the page shows, so that a light theme does not flash dark.
 * `languages` are the ones the page is translated into, English included.
 */
export function renderPage(props: SitePageProps, languages: readonly string[] = []): string {
  const { page } = props;
  const { code, direction } = Languages.byCode(props.language) ?? Languages.ENGLISH;
  const isEnglish = code === Languages.ENGLISH.code;
  const links = new DocLinks("site", page.slug, "", code);
  const search = isEnglish ? "assets/search-index.js" : `assets/search-index.${code}.js`;
  const firstVisit =
    isEnglish && page.slug === "index" ? `<script src="${links.asset("assets/first-visit.js")}"></script>\n` : "";
  // The data is JSON inside a script element: "<" is escaped so that no text can close the element.
  const data = JSON.stringify(props).replaceAll("<", "\\u003c");

  return `<!doctype html>
<html lang="${code}" dir="${direction}" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${firstVisit}<title>${escapeHtml(page.title)} · Qualis</title>
<meta name="description" content="${escapeHtml(page.description)}">
${alternates(props, languages)}<link rel="icon" href="${links.asset("assets/logo.svg")}" type="image/svg+xml">
<link rel="stylesheet" href="${links.asset("assets/styles.css")}">
<script>try{if(localStorage.getItem("qualis-theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}</script>
</head>
<body class="min-h-screen font-sans">
<div id="app">${renderToString(<SitePage {...props} />)}</div>
<script type="application/json" id="page-data">${data}</script>
<script src="${links.asset(search)}"></script>
<script defer src="${links.asset("assets/client.js")}"></script>
</body>
</html>
`;
}
