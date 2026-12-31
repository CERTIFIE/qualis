/** JSON with comments and trailing commas, as `.oxlintrc.json` and `tsconfig.json` allow. */
export class Jsonc {
  /** Parses JSONC text; throws a SyntaxError when it is not JSON once comments and trailing commas are removed. */
  static parse(text: string): unknown {
    return JSON.parse(Jsonc.strip(text));
  }

  /** The text without comments and trailing commas; strings are kept as they are. */
  private static strip(text: string): string {
    let out = "";
    let i = 0;

    while (i < text.length) {
      const c = text[i];

      if (c === '"') {
        const end = Jsonc.stringEnd(text, i);

        out += text.slice(i, end);
        i = end;
      } else if (c === "/" && text[i + 1] === "/") {
        i = Jsonc.indexOrEnd(text, "\n", i);
      } else if (c === "/" && text[i + 1] === "*") {
        i = Jsonc.indexOrEnd(text, "*/", i + 2) + 2;
      } else if (c === "," && Jsonc.closesNext(text, i + 1)) {
        i++;
      } else {
        out += c;
        i++;
      }
    }

    return out;
  }

  /** The index after the closing quote of the string that starts at `start`. */
  private static stringEnd(text: string, start: number): number {
    let i = start + 1;

    while (i < text.length && text[i] !== '"') {
      i += text[i] === "\\" ? 2 : 1;
    }

    return i + 1;
  }

  /** Whether the next character that is not blank nor in a comment closes an object or an array. */
  private static closesNext(text: string, from: number): boolean {
    let i = from;

    while (i < text.length) {
      if (/\s/.test(text[i] ?? "")) {
        i++;
      } else if (text.startsWith("//", i)) {
        i = Jsonc.indexOrEnd(text, "\n", i);
      } else if (text.startsWith("/*", i)) {
        i = Jsonc.indexOrEnd(text, "*/", i + 2) + 2;
      } else {
        return text[i] === "}" || text[i] === "]";
      }
    }

    return false;
  }

  private static indexOrEnd(text: string, search: string, from: number): number {
    const index = text.indexOf(search, from);

    return index === -1 ? text.length : index;
  }
}
