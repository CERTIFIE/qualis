import type { DocBlock, DocInline } from "../types/doc-tree.ts";
import { MarkdownTree } from "../lib/markdown-tree.ts";
import type { RuleTexts } from "../types/rule-texts.ts";
import type { RuleTranslation } from "../types/rule-translation.ts";

/** Compares a translated text with the English one: a translation changes the words, not the code nor the links. */
export class TranslationCheck {
  /** What a guide has in other places or numbers than the English one: sections, blocks, commands, links. */
  static guide(english: string, translated: string): string[] {
    const [original, translation] = [english, translated].map((text) => TranslationCheck.withoutPlaceholders(text));
    const source = MarkdownTree.parse(original ?? "", "page").blocks;
    const target = MarkdownTree.parse(translation ?? "", "page", MarkdownTree.anchors(original ?? "")).blocks;
    const outline = (blocks: readonly DocBlock[]) => blocks.map((b) => TranslationCheck.shape(b));

    return [
      ...TranslationCheck.differences(outline(source), outline(target)),
      ...TranslationCheck.differences(TranslationCheck.fixed(source).sort(), TranslationCheck.fixed(target).sort()),
    ];
  }

  /** What a translated rule lacks, or has of its own. */
  static rule(english: RuleTexts, translated: RuleTranslation): string[] {
    const params = Object.fromEntries((english.params ?? []).map((p) => [p.name, p.description]));
    const pairs = [
      [english.name, translated.name],
      [english.description, translated.description],
      [english.rationale, translated.rationale],
      [english.exceptions, translated.exceptions],
      ...[...new Set([...Object.keys(params), ...Object.keys(translated.params ?? {})])].map((name) => [
        params[name],
        translated.params?.[name],
      ]),
    ];

    return pairs.flatMap(([source = "", target = ""]) =>
      (source === "") === (target === "")
        ? TranslationCheck.differences(TranslationCheck.code(source), TranslationCheck.code(target))
        : [`missing or not in English: ${source || target}`],
    );
  }

  /** `{{repo-url}}` as the address it stands for, so that the links read as links. */
  private static withoutPlaceholders(markdown: string): string {
    return markdown.replaceAll(/\{\{([\w-]+-url)\}\}/g, "https://example.com/$1");
  }

  private static code(text: string): string[] {
    return [...text.matchAll(/`[^`]+`/g)].map(([span]) => span).sort();
  }

  private static differences(source: readonly string[], target: readonly string[]): string[] {
    const left = [...target];
    const missing = source.filter((item) => {
      const i = left.indexOf(item);

      if (i !== -1) {
        left.splice(i, 1);
      }

      return i === -1;
    });

    return [...missing.map((item) => `missing: ${item}`), ...left.map((item) => `not in English: ${item}`)];
  }

  /** The kind of a block and how much it holds. */
  private static shape(block: DocBlock): string {
    switch (block.type) {
      case "heading":
        return `heading ${block.depth}`;
      case "list":
        return `list of ${block.items.length}`;
      case "table":
        return `table of ${block.rows.length} × ${block.header.length}`;
      case "features":
        return `features ${block.items.length}`;
      default:
        return block.type;
    }
  }

  /** What stays as it is: blocks of code, `code`, the emphasis and the targets of the links. */
  private static fixed(blocks: readonly DocBlock[]): string[] {
    return blocks.flatMap((block): string[] => {
      switch (block.type) {
        case "heading":
        case "paragraph":
          return TranslationCheck.inline(block.children);
        case "code":
          return block.panels.map((panel) => panel.code);
        case "list":
          return block.items.flatMap((item) => TranslationCheck.fixed(item));
        case "table":
          return [...block.header, ...block.rows.flat()].flatMap((cell) => TranslationCheck.inline(cell));
        case "callout":
        case "quote":
          return TranslationCheck.fixed(block.children);
        default:
          return [];
      }
    });
  }

  private static inline(items: readonly DocInline[]): string[] {
    return items.flatMap((item): string[] => {
      if (item.type === "code") {
        return [`\`${item.text}\``];
      }

      if (!("children" in item)) {
        return [];
      }

      const mark = item.type === "link" ? JSON.stringify(item.target) : item.type;

      return [mark, ...TranslationCheck.inline(item.children)];
    });
  }
}
