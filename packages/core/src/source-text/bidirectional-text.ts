import type { LineIndex } from "@qualis/plugin-api";
import type { BidirectionalFinding } from "./bidirectional-finding.js";

/**
 * Finds the explicit formatting characters of the Unicode bidirectional algorithm (UAX #9, sections 2.1 to 2.4): they
 * are invisible and change the order in which the text around them is shown. The marks (U+200E, U+200F, U+061C) are
 * left out, because they move no other character.
 */
export class BidirectionalText {
  private static readonly NAMES: ReadonlyMap<string, string> = new Map([
    ["\u202A", "left-to-right embedding"],
    ["\u202B", "right-to-left embedding"],
    ["\u202C", "pop directional formatting"],
    ["\u202D", "left-to-right override"],
    ["\u202E", "right-to-left override"],
    ["\u2066", "left-to-right isolate"],
    ["\u2067", "right-to-left isolate"],
    ["\u2068", "first strong isolate"],
    ["\u2069", "pop directional isolate"],
  ]);

  private static readonly CONTROL = /[\u202A-\u202E\u2066-\u2069]/g;

  /** Whether a text has any of the characters. */
  static isIn(text: string): boolean {
    return text.search(BidirectionalText.CONTROL) !== -1;
  }

  /** The characters of a text, by line. */
  static find(text: string, lines: LineIndex): BidirectionalFinding[] {
    const byLine = new Map<number, RegExpExecArray[]>();

    for (const match of text.matchAll(BidirectionalText.CONTROL)) {
      const line = lines.lineOf(match.index);

      byLine.set(line, [...(byLine.get(line) ?? []), match]);
    }

    return [...byLine.values()].map((matches) => {
      const offsets = matches.map(({ index }) => index);

      return {
        range: lines.range(Math.min(...offsets), Math.max(...offsets) + 1),
        characters: [...new Set(matches.map(([character]) => BidirectionalText.describe(character)))],
      };
    });
  }

  private static describe(character: string): string {
    const code = character.charCodeAt(0).toString(16).toUpperCase();

    return `U+${code} (${BidirectionalText.NAMES.get(character)})`;
  }
}
