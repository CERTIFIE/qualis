import { describe, expect, it } from "vitest";
import { MarkdownTree } from "../lib/markdown-tree.ts";

const parse = (markdown: string, slug = "guide/page") => MarkdownTree.parse(markdown, slug).blocks;

describe("MarkdownTree", () => {
  it("keeps text as text, with the characters HTML would escape", () => {
    expect(parse("a & b < c, `x<y & z`")).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "text", text: "a & b < c, " },
          { type: "code", text: "x<y & z" },
        ],
      },
    ]);
  });

  it("gives headings an anchor and lists levels 2 and 3 in the table of contents", () => {
    const page = MarkdownTree.parse("# Title\n\n## The project's linter decides\n\n### Code & tests\n\n#### Deep", "p");

    expect(page.blocks.map((b) => (b.type === "heading" ? b.id : ""))).toEqual([
      "title",
      "the-projects-linter-decides",
      "code-tests",
      "deep",
    ]);

    expect(page.toc).toEqual([
      { id: "the-projects-linter-decides", depth: 2, text: "The project's linter decides" },
      { id: "code-tests", depth: 3, text: "Code & tests" },
    ]);
  });

  it("resolves links to pages, sections and addresses", () => {
    const [paragraph] = parse("[a](../configuration.html#rules) [b](#here) [c](https://example.com) [d](cli.html)");
    const targets =
      paragraph?.type === "paragraph" ? paragraph.children.flatMap((i) => (i.type === "link" ? [i.target] : [])) : [];

    expect(targets).toEqual([
      { page: "configuration", hash: "rules" },
      { hash: "here" },
      { url: "https://example.com" },
      { page: "guide/cli" },
    ]);
  });

  it("refuses raw HTML and links outside the documentation pages", () => {
    expect(() => parse("<div>x</div>")).toThrow(/unsupported Markdown \(html\)/);
    expect(() => parse("[x](report.json)")).toThrow(/outside the documentation pages/);

    expect(parse("[s](../schemas/report.schema.json)")).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "link", target: { file: "schemas/report.schema.json" }, children: [{ type: "text", text: "s" }] },
        ],
      },
    ]);
  });

  it("merges consecutive tab fences into one block, and reads the title of a fence", () => {
    expect(
      parse(
        '```bash tab=npm\nnpm i\n```\n\n```bash tab=pnpm\npnpm add\n```\n\n```json title="qualis.config.json"\n{}\n```',
      ),
    ).toEqual([
      {
        type: "code",
        title: "",
        panels: [
          { label: "npm", code: "npm i" },
          { label: "pnpm", code: "pnpm add" },
        ],
      },
      { type: "code", title: "qualis.config.json", panels: [{ label: "qualis.config.json", code: "{}" }] },
    ]);
  });

  it("turns marked blockquotes into callouts and keeps the others", () => {
    expect(parse("> [!TIP]\n> Use **this**.\n\n> Plain.")).toEqual([
      {
        type: "callout",
        kind: "tip",
        children: [
          {
            type: "paragraph",
            children: [
              { type: "text", text: "Use " },
              { type: "strong", children: [{ type: "text", text: "this" }] },
              { type: "text", text: "." },
            ],
          },
        ],
      },
      { type: "quote", children: [{ type: "paragraph", children: [{ type: "text", text: "Plain." }] }] },
    ]);
  });

  it("reads task lists", () => {
    const [list] = parse("- [ ] open\n- [x] done\n");

    expect(list?.type === "list" ? [list.checks, list.items] : null).toEqual([
      [false, true],
      [
        [{ type: "paragraph", children: [{ type: "text", text: "open" }] }],
        [{ type: "paragraph", children: [{ type: "text", text: "done" }] }],
      ],
    ]);
  });

  it("reads lists, tight and loose, tables, rules and feature grids", () => {
    expect(parse("- one\n- two\n\n---\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```features\nFast | Very.\n```")).toEqual([
      {
        type: "list",
        ordered: false,
        start: 1,
        loose: false,
        checks: [null, null],
        items: [
          [{ type: "paragraph", children: [{ type: "text", text: "one" }] }],
          [{ type: "paragraph", children: [{ type: "text", text: "two" }] }],
        ],
      },
      { type: "rule" },
      {
        type: "table",
        header: [[{ type: "text", text: "A" }], [{ type: "text", text: "B" }]],
        rows: [[[{ type: "text", text: "1" }], [{ type: "text", text: "2" }]]],
      },
      { type: "features", items: [{ title: "Fast", text: "Very." }] },
    ]);
  });
});
