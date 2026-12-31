/** Patterns of the analysed project's configuration where `*` matches any text. */
export class Wildcard {
  /**
   * Whether `text` matches `pattern`, where `*` matches any text (also `/` and nothing) and every other character
   * matches itself. Linear in the length of the text for each part of the pattern: the patterns come from the analysed
   * project's configuration, and a regular expression built from them (`a*a*a*…b`) would backtrack.
   */
  static matches(pattern: string, text: string): boolean {
    const parts = pattern.split("*");
    const first = parts[0] ?? "";
    const last = parts.at(-1) ?? "";

    if (parts.length === 1) {
      return pattern === text;
    }

    if (text.length < first.length + last.length || !text.startsWith(first) || !text.endsWith(last)) {
      return false;
    }

    // The middle parts in order, each at its first position after the previous one, within the text between the ends.
    let from = first.length;
    const until = text.length - last.length;

    for (const part of parts.slice(1, -1)) {
      const at = text.indexOf(part, from);

      if (at === -1 || at + part.length > until) {
        return false;
      }

      from = at + part.length;
    }

    return true;
  }
}
