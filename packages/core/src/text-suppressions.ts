import { Suppressions, type LineIndex } from "@qualis/plugin-api";

/** The `qualis-ignore` directives of a file of any language: how a comment is written depends on the language. */
export class TextSuppressions {
  static of(text: string, lines: LineIndex): Suppressions {
    const comments = [...text.matchAll(/qualis-ignore-[^\r\n]*/g)].map((match) => {
      const line = lines.lineOf(match.index);

      return { startLine: line, endLine: line, text: match[0] };
    });

    return Suppressions.parse(comments);
  }
}
