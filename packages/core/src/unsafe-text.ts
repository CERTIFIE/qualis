/**
 * Code points that would let text from outside (an analysed project, an advisory database) act on a terminal or
 * reorder what a person reads: C0 controls, DEL, C1 controls, bidirectional marks and overrides.
 */
export class UnsafeText {
  /** Whether a code point is unsafe. Tab and line feed are unsafe only in text meant for one line. */
  static isUnsafeCodePoint(code: number, singleLine = false): boolean {
    if (code === 0x09 || code === 0x0a) {
      return singleLine;
    }

    return (
      code <= 0x1f ||
      (code >= 0x7f && code <= 0x9f) ||
      code === 0x200e ||
      code === 0x200f ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069)
    );
  }

  /** Whether the text contains an unsafe code point. */
  static hasUnsafeCharacters(text: string, singleLine = false): boolean {
    for (const char of text) {
      if (UnsafeText.isUnsafeCodePoint(char.codePointAt(0) ?? 0, singleLine)) {
        return true;
      }
    }

    return false;
  }

  /** The text without its unsafe code points, line feeds and tabs kept. */
  static withoutUnsafeCharacters(text: string): string {
    let out = "";

    for (const char of text) {
      if (!UnsafeText.isUnsafeCodePoint(char.codePointAt(0) ?? 0)) {
        out += char;
      }
    }

    return out;
  }
}
