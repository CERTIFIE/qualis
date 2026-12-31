import { UnsafeText } from "@qualis/core";

/**
 * Text from the analysed project or from the network (file names, configuration values, messages, advisory text)
 * made safe for a terminal: control characters (ESC, CR, backspace…), C1 controls and bidirectional overrides are
 * shown as escapes, so that such text cannot move the cursor, erase a line or reorder what the person reads.
 */
export class SafeText {
  /** The text on one line: line feeds and tabs are escaped too. */
  static line(text: string): string {
    return SafeText.escape(text, true);
  }

  /** The text with its line feeds and tabs. */
  static lines(text: string): string {
    return SafeText.escape(text, false);
  }

  private static escape(text: string, singleLine: boolean): string {
    let out = "";

    for (const char of text) {
      const code = char.codePointAt(0) ?? 0;

      out += UnsafeText.isUnsafeCodePoint(code, singleLine) ? SafeText.escapeCode(code) : char;
    }

    return out;
  }

  private static escapeCode(code: number): string {
    const hex = code.toString(16);

    return code <= 0xff ? `\\x${hex.padStart(2, "0")}` : `\\u${hex.padStart(4, "0")}`;
  }
}
