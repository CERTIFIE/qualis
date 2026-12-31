import path from "node:path";
import { Lexer, type Token, type Tokens } from "marked";
import type { DocBlock, DocCalloutKind, DocCodePanel, DocInline, DocTarget } from "../types/doc-tree.ts";
import type { DocsTocEntry } from "../types/docs-data.ts";

/** A Markdown page turned into the documentation tree, with its "On this page" entries. */
export interface MarkdownPage {
  blocks: DocBlock[];
  toc: DocsTocEntry[];
}

/**
 * Turns the Markdown of a page into the tree of doc-tree.ts. Besides GitHub Markdown it knows three conventions of
 * the documentation: consecutive fences with `tab=NAME` become one block with tabs, `> [!NOTE]`, `> [!TIP]` and
 * `> [!WARNING]` become callouts, and a `features` fence (one `Title | text` per line) becomes a grid of features.
 * Raw HTML is refused: every page renders the same way in both hosts.
 */
export class MarkdownTree {
  private static readonly CALLOUTS: readonly DocCalloutKind[] = ["note", "tip", "warning"];

  private readonly toc: DocsTocEntry[] = [];
  private readonly slug: string;
  /** The anchors still to give to the headings of a translation; null when each heading names its own. */
  private readonly anchors: string[] | null;

  private constructor(slug: string, anchors: readonly string[] | null) {
    this.slug = slug;
    this.anchors = anchors && [...anchors];
  }

  /**
   * The tree of a page; `slug` (`rules/typescript/no-eval`) resolves its relative links. A translation takes the
   * `anchors` of the English page, one for each of its headings.
   */
  static parse(markdown: string, slug: string, anchors: readonly string[] | null = null): MarkdownPage {
    const tree = new MarkdownTree(slug, anchors);
    const blocks = tree.blocks(Lexer.lex(markdown, { gfm: true }));

    if (tree.anchors?.length) {
      throw new Error(`${slug}: the translation has no heading for "${tree.anchors.join('", "')}"`);
    }

    return { blocks, toc: tree.toc };
  }

  /** The anchors of the headings of a page, in order. */
  static anchors(markdown: string): string[] {
    return MarkdownTree.parse(markdown, "").blocks.flatMap((block) => (block.type === "heading" ? [block.id] : []));
  }

  /** The anchor of a heading: lower case, apostrophes dropped, every other run of punctuation a dash. */
  static anchor(text: string): string {
    return text
      .toLowerCase()
      .replaceAll(/['’]/g, "")
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "");
  }

  /** The plain text of inline content. */
  static plainText(inlines: readonly DocInline[]): string {
    return inlines
      .map((i) => {
        if (i.type === "text" || i.type === "code") {
          return i.text;
        }

        return i.type === "br" ? " " : MarkdownTree.plainText(i.children);
      })
      .join("");
  }

  private blocks(tokens: readonly Token[]): DocBlock[] {
    const out: DocBlock[] = [];

    for (const token of tokens) {
      const tab = token.type === "code" ? /tab=(\S+)/.exec((token as Tokens.Code).lang ?? "")?.[1] : undefined;
      const previous = out.at(-1);

      if (tab !== undefined && previous?.type === "code" && previous.title === "" && previous.panels.length > 0) {
        previous.panels.push({ label: tab, code: (token as Tokens.Code).text });
      } else if (token.type !== "space") {
        out.push(...this.block(token, tab));
      }
    }

    return out;
  }

  private block(token: Token, tab: string | undefined): DocBlock[] {
    switch (token.type) {
      case "heading":
        return [this.heading(token as Tokens.Heading)];
      case "paragraph":
      case "text":
        return [{ type: "paragraph", children: this.inlines((token as Tokens.Paragraph).tokens) }];
      case "list":
        return [this.list(token as Tokens.List)];
      case "code":
        return [this.code(token as Tokens.Code, tab)];
      case "table":
        return [this.table(token as Tokens.Table)];
      case "blockquote":
        return [this.quote(token as Tokens.Blockquote)];
      case "hr":
        return [{ type: "rule" }];
      case "checkbox":
        // The state of a task is on its list item.
        return [];
      default:
        throw new Error(`${this.slug}: unsupported Markdown (${token.type}): ${token.raw.slice(0, 60)}`);
    }
  }

  private heading(token: Tokens.Heading): DocBlock {
    const children = this.inlines(token.tokens);
    const text = MarkdownTree.plainText(children);
    const id = this.anchors ? this.anchors.shift() : MarkdownTree.anchor(text);

    if (id === undefined) {
      throw new Error(`${this.slug}: the English page has no heading for "${text}"`);
    }

    if (token.depth === 2 || token.depth === 3) {
      this.toc.push({ id, depth: token.depth, text });
    }

    return { type: "heading", depth: token.depth, id, children };
  }

  private list(token: Tokens.List): DocBlock {
    return {
      type: "list",
      ordered: token.ordered,
      start: typeof token.start === "number" ? token.start : 1,
      loose: token.loose,
      items: token.items.map((item) => this.blocks(item.tokens)),
      checks: token.items.map((item) => (item.task ? Boolean(item.checked) : null)),
    };
  }

  private code(token: Tokens.Code, tab: string | undefined): DocBlock {
    const [language = "", ...rest] = (token.lang ?? "").split(/\s+/);

    if (language === "features") {
      return {
        type: "features",
        items: token.text
          .split("\n")
          .filter((line) => line.trim() !== "")
          .map((line) => {
            const bar = line.indexOf("|");

            return { title: line.slice(0, bar).trim(), text: line.slice(bar + 1).trim() };
          }),
      };
    }

    if (tab !== undefined) {
      return { type: "code", title: "", panels: [{ label: tab, code: token.text }] };
    }

    const title = /title="([^"]+)"/.exec(rest.join(" "))?.[1] ?? language;
    const panel: DocCodePanel = { label: title, code: token.text };

    return { type: "code", title, panels: [panel] };
  }

  private table(token: Tokens.Table): DocBlock {
    return {
      type: "table",
      header: token.header.map((cell) => this.inlines(cell.tokens)),
      rows: token.rows.map((row) => row.map((cell) => this.inlines(cell.tokens))),
    };
  }

  /** A blockquote, or a callout when its first paragraph starts with `[!NOTE]`, `[!TIP]` or `[!WARNING]`. */
  private quote(token: Tokens.Blockquote): DocBlock {
    const children = this.blocks(token.tokens);
    const first = children[0];
    const lead = first?.type === "paragraph" ? first.children[0] : undefined;
    const kind = MarkdownTree.CALLOUTS.find(
      (k) => lead?.type === "text" && lead.text.startsWith(`[!${k.toUpperCase()}]`),
    );

    if (!kind || first?.type !== "paragraph" || lead?.type !== "text") {
      return { type: "quote", children };
    }

    const text = lead.text.slice(kind.length + 3).trimStart();
    const rest = first.children.slice(1);

    return {
      type: "callout",
      kind,
      children: [
        { type: "paragraph", children: text ? [{ type: "text", text }, ...rest] : rest },
        ...children.slice(1),
      ],
    };
  }

  private inlines(tokens: readonly Token[] | undefined): DocInline[] {
    const out: DocInline[] = [];

    for (const inline of (tokens ?? []).flatMap((token) => this.inline(token))) {
      const previous = out.at(-1);

      // Adjacent text (split by escapes) is one text.
      if (inline.type === "text" && previous?.type === "text") {
        previous.text += inline.text;
      } else {
        out.push(inline);
      }
    }

    return out;
  }

  private inline(token: Token): DocInline[] {
    switch (token.type) {
      case "text": {
        const text = token as Tokens.Text;

        return text.tokens?.length ? this.inlines(text.tokens) : [{ type: "text", text: text.text }];
      }
      case "escape":
        return [{ type: "text", text: (token as Tokens.Escape).text }];
      case "strong":
      case "em":
      case "del":
        return [{ type: token.type, children: this.inlines((token as Tokens.Strong).tokens) }];
      case "codespan":
        return [{ type: "code", text: (token as Tokens.Codespan).text }];
      case "link": {
        const link = token as Tokens.Link;

        return [{ type: "link", target: this.target(link.href), children: this.inlines(link.tokens) }];
      }
      case "br":
        return [{ type: "br" }];
      case "checkbox":
        return [];
      default:
        throw new Error(`${this.slug}: unsupported Markdown (${token.type}): ${token.raw.slice(0, 60)}`);
    }
  }

  /** Where a link leads: a page of the documentation (`configuration.html#rules`), a section, or an address. */
  private target(href: string): DocTarget {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return { url: href };
    }

    const [file = "", hash] = href.split("#");

    if (file === "") {
      return { hash: hash ?? "" };
    }

    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(this.slug), file));

    if (resolved.startsWith("schemas/") && resolved.endsWith(".json")) {
      return { file: resolved };
    }

    if (!file.endsWith(".html")) {
      throw new Error(`${this.slug}: a link to "${href}" leads outside the documentation pages`);
    }

    const page = path.posix.normalize(path.posix.join(path.posix.dirname(this.slug), file.slice(0, -".html".length)));

    return hash === undefined ? { page } : { page, hash };
  }
}
