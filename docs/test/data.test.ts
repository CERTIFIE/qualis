import { beforeAll, describe, expect, it } from "vitest";
import type { DocBlock, DocInline, DocTarget } from "../types/doc-tree.ts";
import { buildData } from "../build/data.ts";
import type { DocsNav, DocsPage, DocsSearchEntry } from "../types/docs-data.ts";

let data: { pages: DocsPage[]; nav: DocsNav; search: DocsSearchEntry[] };

/** Every link target of a list of blocks. */
function targets(blocks: readonly DocBlock[]): DocTarget[] {
  const inline = (items: readonly DocInline[]): DocTarget[] =>
    items.flatMap((i) => {
      if (i.type === "link") {
        return [i.target, ...inline(i.children)];
      }

      return "children" in i ? inline(i.children) : [];
    });

  return blocks.flatMap((b): DocTarget[] => {
    switch (b.type) {
      case "heading":
      case "paragraph":
        return inline(b.children);
      case "list":
        return b.items.flatMap((item) => targets(item));
      case "table":
        return [...b.header, ...b.rows.flat()].flatMap((cell) => inline(cell));
      case "callout":
      case "quote":
        return targets(b.children);
      default:
        return [];
    }
  });
}

/** The anchors of a page: its headings. */
const anchors = (page: DocsPage) => new Set(page.blocks.flatMap((b) => (b.type === "heading" ? [b.id] : [])));

beforeAll(async () => {
  data = await buildData();
}, 120_000);

describe("the documentation data", () => {
  it("has a title and a group on every page, and unique slugs", () => {
    expect(data.pages.filter((p) => !p.title || !p.group).map((p) => p.slug)).toEqual([]);
    expect(new Set(data.pages.map((p) => p.slug)).size).toBe(data.pages.length);
  });

  it("links only to pages and sections that exist", () => {
    const bySlug = new Map(data.pages.map((p) => [p.slug, p]));
    const broken = data.pages.flatMap((page) =>
      targets(page.blocks).flatMap((t) => {
        if ("url" in t || "file" in t) {
          return [];
        }

        const target = "page" in t ? bySlug.get(t.page) : page;

        if (!target) {
          return [`${page.slug} → ${"page" in t ? t.page : ""}`];
        }

        return t.hash && !anchors(target).has(t.hash) ? [`${page.slug} → ${target.slug}#${t.hash}`] : [];
      }),
    );

    expect(broken).toEqual([]);
  });

  it("navigates and searches only pages that exist", () => {
    const slugs = new Set(data.pages.map((p) => p.slug));
    const listed = [
      ...data.nav.groups.flatMap((g) => g.items.map((i) => i.slug)),
      ...data.nav.top.map((t) => t.slug),
      ...data.search.map((s) => s.slug),
      ...data.pages.flatMap((p) => [p.prev?.slug, p.next?.slug].filter((s): s is string => s !== undefined)),
    ];

    expect(listed.filter((s) => !slugs.has(s))).toEqual([]);
  });
});
