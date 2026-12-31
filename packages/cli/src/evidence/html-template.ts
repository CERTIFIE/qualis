import { SafeText } from "../terminal/safe-text.js";

/** The data of a template: texts, numbers, flags, lists and nested data. */
export type TemplateData = { [name: string]: TemplateValue };

type TemplateValue = string | number | boolean | null | TemplateData | TemplateValue[];

type Section = { kind: "section"; name: string; inverted: boolean; nodes: Node[] };
type Node = { kind: "text"; text: string } | { kind: "value"; name: string } | Section;

/**
 * A small HTML template, a subset of Mustache: `{{name}}` writes a value, always escaped; `{{#name}}…{{/name}}`
 * repeats its content for each item of a list, or shows it when the value is there (not empty, zero or false); `{{^name}}…{{/name}}` shows it
 * when the value is missing. A template runs no code, and an unknown name is an error rather than an empty space.
 */
export class HtmlTemplate {
  private static readonly TAG = /\{\{([#^/]?)([\w.]+)\}\}/g;
  private static readonly ESCAPES = new Map([
    ["&", "&amp;"],
    ["<", "&lt;"],
    [">", "&gt;"],
    ['"', "&quot;"],
    ["'", "&#39;"],
  ]);

  private constructor(private readonly nodes: Node[]) {}

  static parse(source: string): HtmlTemplate {
    const root: Node[] = [];
    const open: Section[] = [];
    let end = 0;

    for (const match of source.matchAll(HtmlTemplate.TAG)) {
      const [tag, mark, name = ""] = match;
      const nodes = open.at(-1)?.nodes ?? root;

      nodes.push({ kind: "text", text: source.slice(end, match.index) });
      end = match.index + tag.length;

      if (mark === "/") {
        HtmlTemplate.close(open, name);
      } else if (mark === "") {
        nodes.push({ kind: "value", name });
      } else {
        const section: Section = { kind: "section", name, inverted: mark === "^", nodes: [] };

        nodes.push(section);
        open.push(section);
      }
    }

    const [unclosed] = open;

    if (unclosed) {
      throw new Error(`Template: the section "${unclosed.name}" is not closed`);
    }

    root.push({ kind: "text", text: source.slice(end) });

    return new HtmlTemplate(root);
  }

  /** The template filled in with the data. */
  render(data: TemplateData): string {
    return HtmlTemplate.renderNodes(this.nodes, [data]);
  }

  private static close(open: Section[], name: string): void {
    const section = open.pop();

    if (section?.name !== name) {
      throw new Error(`Template: {{/${name}}} does not close the section open there (${section?.name ?? "none"})`);
    }
  }

  /** `scopes` holds the data of the enclosing sections, the innermost last. */
  private static renderNodes(nodes: readonly Node[], scopes: readonly TemplateData[]): string {
    return nodes.map((node) => HtmlTemplate.renderNode(node, scopes)).join("");
  }

  private static renderNode(node: Node, scopes: readonly TemplateData[]): string {
    switch (node.kind) {
      case "text":
        return node.text;
      case "value":
        return HtmlTemplate.escape(HtmlTemplate.find(node.name, scopes));
      default:
        return HtmlTemplate.renderSection(node, scopes);
    }
  }

  private static renderSection(section: Section, scopes: readonly TemplateData[]): string {
    const value = HtmlTemplate.find(section.name, scopes);
    const items = HtmlTemplate.items(value);

    if (section.inverted) {
      return items.length === 0 ? HtmlTemplate.renderNodes(section.nodes, scopes) : "";
    }

    return items
      .map((item) => HtmlTemplate.renderNodes(section.nodes, HtmlTemplate.isData(item) ? [...scopes, item] : scopes))
      .join("");
  }

  /** What a section repeats for: the items of a list, or the value itself when there is one. */
  private static items(value: TemplateValue): TemplateValue[] {
    if (Array.isArray(value)) {
      return value;
    }

    return value === null || value === false || value === "" || value === 0 ? [] : [value];
  }

  /** The value of `name` or `outer.inner` in the innermost scope that has it. */
  private static find(name: string, scopes: readonly TemplateData[]): TemplateValue {
    const [first = "", ...rest] = name.split(".");
    let value: TemplateValue | undefined = scopes.findLast((scope) => Object.hasOwn(scope, first))?.[first];

    for (const key of rest) {
      value = HtmlTemplate.isData(value) && Object.hasOwn(value, key) ? value[key] : undefined;
    }

    if (value === undefined) {
      throw new Error(`Template: unknown field "${name}"`);
    }

    return value;
  }

  private static isData(value: TemplateValue | undefined): value is TemplateData {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static escape(value: TemplateValue): string {
    if (typeof value !== "string" && typeof value !== "number") {
      return "";
    }

    return SafeText.lines(String(value)).replace(/[&<>"']/g, (char) => HtmlTemplate.ESCAPES.get(char) ?? char);
  }
}
