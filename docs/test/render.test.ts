import { describe, expect, it } from "vitest";
import texts from "../dictionaries/en/interface.json" with { type: "json" };
import { renderPage } from "../website/render.tsx";

const PAGE = {
  slug: "usage",
  title: "Usage",
  description: "How to use Qualis",
  group: "Guides",
  wide: false,
  toc: [],
  blocks: [],
  markdown: "",
  prev: null,
  next: null,
  source: null,
};
const NAV = {
  version: "1.0.0",
  versionLabel: "1.0.0",
  siteUrl: "https://example.com/docs",
  stableUrl: null,
  releaseUrl: "https://example.com/release",
  repositoryUrl: "https://example.com",
  top: [],
  groups: [],
};

describe("a page of the website", () => {
  it("loads classic scripts only, as browsers refuse modules on file:// pages", () => {
    const html = renderPage({ page: PAGE, nav: NAV, language: "en", texts });

    expect(html).toContain("assets/client.js");
    expect(html).not.toContain('type="module"');
  });

  it("names its language, its search and the same page in the others", () => {
    const nav = { ...NAV, siteUrl: "https://example.com/docs/" };
    const html = renderPage({ page: PAGE, nav, language: "ja", texts }, ["en", "ja"]);

    expect(html).toContain('<html lang="ja" dir="ltr"');
    expect(html).toContain('src="../assets/search-index.ja.js"');
    expect(html).toContain('hreflang="ja" href="https://example.com/docs/ja/usage.html"');
    expect(html).toContain('hreflang="x-default" href="https://example.com/docs/usage.html"');
  });

  it("asks for the language only on the English introduction", () => {
    const html = (slug: string, language: string) => renderPage({ page: { ...PAGE, slug }, nav: NAV, language, texts });

    expect(html("index", "en")).toContain("assets/first-visit.js");
    expect(html("usage", "en")).not.toContain("assets/first-visit.js");
    expect(html("index", "it")).not.toContain("assets/first-visit.js");
  });
});
