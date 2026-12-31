export class LockText {
  // Small string helpers of the manifest readers, written as loops: the equivalent regular expressions (`/\(.*$/`,
  // `/^['"]|['"]$/g`) backtrack on long input, and manifests come from the analysed project.

  /** The value up to the first `char` (all of it without one). */
  static beforeFirst(value: string, char: string): string {
    const at = value.indexOf(char);

    return at === -1 ? value : value.slice(0, at);
  }

  /** The value without one leading and one trailing quote (single or double). */
  static withoutQuotes(value: string): string {
    const start = value.startsWith('"') || value.startsWith("'") ? 1 : 0;
    const end = value.length > start && (value.endsWith('"') || value.endsWith("'")) ? value.length - 1 : value.length;

    return value.slice(start, end);
  }

  /** Whether `line` is an indented key line `<spaces>key:` with nothing after the colon but spaces. */
  static isIndentedKey(line: string, key: string): boolean {
    const content = line.trimEnd();

    return content.length > key.length + 1 && /^\s/.test(content) && content.trimStart() === `${key}:`;
  }

  /** The index of the closing quote of a YAML scalar quoted with `quote` at 0, or -1. */
  private static closingQuote(line: string, quote: string): number {
    for (let i = 1; i < line.length; i++) {
      if (quote === '"' && line[i] === "\\") {
        i++;
      } else if (line[i] === quote) {
        if (quote === "'" && line[i + 1] === "'") {
          i++;
        } else {
          return i;
        }
      }
    }

    return -1;
  }

  /** The index of the colon that ends the key of a block YAML line, or -1. */
  private static keyColon(line: string): number {
    const quote = line[0];

    if (quote === "'" || quote === '"') {
      const close = LockText.closingQuote(line, quote);

      if (close !== -1 && line[close + 1] === ":") {
        return close + 1;
      }
    }

    return line.indexOf(":");
  }

  /** The text between the quotes of a quoted YAML key, the key itself otherwise. */
  private static unquote(key: string): string {
    const quoted = key.length >= 2 && (key[0] === "'" || key[0] === '"') && key.at(-1) === key[0];

    return quoted ? key.slice(1, -1) : key;
  }

  /**
   * A `key: value` line of block YAML (trimmed): the key without its quotes and the value, undefined after a bare `key:`.
   * Null when the line has no key, or when the colon is followed by something else than spaces.
   */
  static yamlKeyValue(line: string): { key: string; value: string | undefined } | null {
    const colon = LockText.keyColon(line);

    if (colon < 1) {
      return null;
    }

    const after = line.slice(colon + 1);

    if (after !== "" && !/^\s/.test(after)) {
      return null;
    }

    return { key: LockText.unquote(line.slice(0, colon)), value: after === "" ? undefined : after.trimStart() };
  }

  /** A dependency line of a yarn lockfile entry (trimmed): `name "range"`, `"@scope/name" range` or `name: range`. */
  static yarnDependency(line: string): { name: string; range: string } | null {
    const quote = line.startsWith('"') ? '"' : "";
    let end = quote.length;

    while (end < line.length && line[end] !== '"' && line[end] !== ":" && !/\s/.test(line[end]!)) {
      end++;
    }

    const name = line.slice(quote.length, end);
    let rest = line.slice(end);

    if (name === "" || name.slice(name.startsWith("@") ? 1 : 0) === "" || !rest.startsWith(quote)) {
      return null;
    }

    rest = rest.slice(quote.length);
    rest = rest.startsWith(":") ? rest.slice(1) : rest;

    if (!/^\s/.test(rest)) {
      return null;
    }

    const range = LockText.withoutQuotes(rest.trimStart());

    return range === "" || range.includes('"') ? null : { name, range };
  }

  /** The package and range an alias stands for (`npm:string-width@^4.2.0`), or null when the text is no alias. */
  static npmAlias(spec: string): { name: string; range: string } | null {
    const target = spec.startsWith("npm:") ? spec.slice("npm:".length) : "";
    const at = target.indexOf("@", 1);

    return at === -1 ? null : { name: target.slice(0, at), range: target.slice(at + 1) };
  }
}
