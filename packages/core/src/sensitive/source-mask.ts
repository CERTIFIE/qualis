import type { TextRange } from "@qualis/schema";
import { LineIndex } from "@qualis/plugin-api";

/** Hides values in the source a report includes, so that the report does not carry the secrets it reports. */
export class SourceMask {
  /** The text with `*` in place of every character of the ranges; lines and columns stay where they are. */
  static hide(text: string, ranges: readonly TextRange[]): string {
    const lines = new LineIndex(text);
    const offset = (line: number, column: number) => lines.startOf(line) + column - 1;
    let hidden = text;

    for (const { startLine, startColumn, endLine, endColumn } of ranges) {
      const start = offset(startLine, startColumn);
      const end = offset(endLine, endColumn);

      hidden = hidden.slice(0, start) + hidden.slice(start, end).replaceAll(/[^\r\n]/g, "*") + hidden.slice(end);
    }

    return hidden;
  }
}
