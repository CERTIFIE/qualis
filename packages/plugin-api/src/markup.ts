import type { TextRange } from "@qualis/schema";
import type { LineIndex } from "./text.js";

/** An element of a page, as the accessibility rules see it. */
export interface MarkupElement {
  /** The name of the tag as it is written. */
  name: string;
  /** The attributes by their HTML name in lower case; undefined for a value known only when the page is made. */
  attributes: ReadonlyMap<string, string | undefined>;
  /** Whether other attributes come from somewhere else, so that a missing one proves nothing. */
  hasMore: boolean;
  /** Whether it is inside a `<label>`. */
  isLabelled: boolean;
  /** Where its opening tag is. */
  range: TextRange;
}

/** The elements whose content is not markup. */
const RAW = new Set(["script", "style", "textarea", "title"]);

const ATTRIBUTE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * Reads the elements of an HTML template. The code of the server must already be hidden: each character of it replaced
 * by `Markup.HIDDEN`, so that every position stays the same.
 */
export class Markup {
  /** Stands for a character of code that runs on the server. */
  static readonly HIDDEN = "\uE000";

  private readonly elements: MarkupElement[] = [];
  private labels = 0;

  private constructor(
    private readonly text: string,
    private readonly lines: LineIndex,
  ) {}

  /** The text with some of its code hidden; the line breaks stay. */
  static hide(code: string): string {
    return code.replaceAll(/[^\r\n]/g, Markup.HIDDEN);
  }

  static read(text: string, lines: LineIndex): MarkupElement[] {
    return new Markup(text, lines).readAll();
  }

  private readAll(): MarkupElement[] {
    let position = this.text.indexOf("<");

    while (position >= 0) {
      position = this.text.indexOf("<", this.readAt(position));
    }

    return this.elements;
  }

  /** Reads the tag or the comment that starts at a position, and gives where it ends. */
  private readAt(start: number): number {
    if (this.text.startsWith("<!--", start)) {
      return this.after("-->", start + 4);
    }

    const [, slash, name] = /^<(\/?)([a-z][\w.:-]*)/i.exec(this.text.slice(start, start + 128)) ?? [];

    if (name === undefined) {
      return start + 1;
    }

    const end = this.endOfTag(start);
    const isLabel = /label$/i.test(name);

    if (slash) {
      this.labels -= isLabel && this.labels > 0 ? 1 : 0;

      return end;
    }

    this.add(name, start, end);

    if (this.text[end - 2] === "/") {
      return end;
    }

    this.labels += isLabel ? 1 : 0;

    return RAW.has(name.toLowerCase()) ? this.after(`</${name}`, end) : end;
  }

  private after(closing: string, from: number): number {
    const index = this.text.indexOf(closing, from);

    if (index < 0) {
      return this.text.length;
    }

    return closing.startsWith("<") ? index : index + closing.length;
  }

  /** Where a tag ends: its first `>` outside the quotes. */
  private endOfTag(start: number): number {
    let quote = "";

    for (let i = start; i < this.text.length; i++) {
      const char = this.text.charAt(i);

      if (quote) {
        quote = char === quote ? "" : quote;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === ">") {
        return i + 1;
      }
    }

    return this.text.length;
  }

  private add(name: string, start: number, end: number): void {
    const attributes = new Map<string, string | undefined>();
    let hasMore = false;

    for (const match of this.text.slice(start + name.length + 1, end - 1).matchAll(ATTRIBUTE)) {
      const [, written = "", double, single, bare] = match;
      const value = double ?? single ?? bare ?? "";

      if (written.includes(Markup.HIDDEN) || /^@(?!on|bind)/.test(written)) {
        hasMore = true;
      } else {
        // `@onclick:preventDefault` of Blazor and `@onclick` are the event.
        const [key = ""] = written.replace(/^@/, "").toLowerCase().split(":", 1);

        attributes.set(key, value.includes(Markup.HIDDEN) ? undefined : value);
      }
    }

    this.elements.push({
      name,
      attributes,
      hasMore,
      isLabelled: this.labels > 0,
      range: this.lines.range(start, end),
    });
  }
}
