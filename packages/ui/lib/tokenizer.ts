/** Keyword, string, comment, number, type, function call, or plain text. */
export type TokenKind = "k" | "s" | "c" | "n" | "t" | "f" | null;
export type Segment = { text: string; kind: TokenKind };

/**
 * A small tokenizer for TypeScript, JavaScript and C#: keywords, strings, comments, numbers, types and calls. It only
 * colours text; it does not need to be a parser. It goes through a file line by line and remembers the comment or the
 * template a line leaves open.
 */
export class Tokenizer {
  private static readonly KEYWORDS = new Set(
    (
      "import export from const let var function return if else for while do switch case break continue new class extends implements interface " +
      "type enum async await try catch finally throw typeof instanceof in of as default public private protected readonly static void null " +
      "undefined true false this super yield satisfies keyof declare namespace using internal sealed override virtual abstract record struct " +
      "string int bool long double decimal object base is out ref params foreach lock get set init where"
    ).split(" "),
  );

  /** What the previous lines left open. */
  private open: "comment" | "template" | null = null;

  static tokenize(lines: readonly string[]): Segment[][] {
    const tokenizer = new Tokenizer();

    return lines.map((line) => tokenizer.line(line));
  }

  private line(line: string): Segment[] {
    const segments: Segment[] = [];
    let at = 0;

    while (at < line.length) {
      const segment = this.next(line, at);

      segments.push(segment);
      at += segment.text.length;
    }

    return segments;
  }

  /** The segment that starts at a position; it is never empty. */
  private next(line: string, at: number): Segment {
    if (this.open === "comment") {
      return { text: this.untilClosed(line, line.indexOf("*/", at), at, 2), kind: "c" };
    }

    if (this.open === "template") {
      return { text: this.untilClosed(line, Tokenizer.quote(line, at, "`"), at, 1), kind: "s" };
    }

    return this.comment(line, at) ?? this.text(line, at) ?? Tokenizer.word(line, at) ?? Tokenizer.other(line, at);
  }

  /** The text up to the end of what is open, or the rest of the line when it goes on (`end` is -1). */
  private untilClosed(line: string, end: number, at: number, length: number): string {
    if (end < 0) {
      return line.slice(at);
    }

    this.open = null;

    return line.slice(at, end + length);
  }

  private comment(line: string, at: number): Segment | null {
    if (line.startsWith("//", at)) {
      return { text: line.slice(at), kind: "c" };
    }

    if (line.startsWith("/*", at)) {
      this.open = "comment";

      return { text: "/*", kind: "c" };
    }

    return null;
  }

  private text(line: string, at: number): Segment | null {
    const quote = line.charAt(at);

    if (quote === "`") {
      this.open = "template";

      return { text: quote, kind: "s" };
    }

    if (quote !== '"' && quote !== "'") {
      return null;
    }

    const end = Tokenizer.quote(line, at + 1, quote);

    return { text: end < 0 ? line.slice(at) : line.slice(at, end + 1), kind: "s" };
  }

  /** Where the closing quote is, escaped ones left out; -1 when the line has none. */
  private static quote(line: string, from: number, quote: string): number {
    let at = from;

    while (at < line.length && line[at] !== quote) {
      at += line[at] === "\\" ? 2 : 1;
    }

    return at < line.length ? at : -1;
  }

  private static word(line: string, at: number): Segment | null {
    const [word] = /^[A-Za-z_$][\w$]*/.exec(line.slice(at)) ?? [];

    return word ? { text: word, kind: Tokenizer.wordKind(word, line[at + word.length]) } : null;
  }

  private static wordKind(word: string, next: string | undefined): TokenKind {
    if (Tokenizer.KEYWORDS.has(word)) {
      return "k";
    }

    if (/^[A-Z]/.test(word)) {
      return "t";
    }

    return next === "(" ? "f" : null;
  }

  /** A number, or the punctuation and the spaces up to the next thing to colour. */
  private static other(line: string, at: number): Segment {
    const rest = line.slice(at);
    const [number] = /^\d[\d_.xXa-fA-FnN]*/.exec(rest) ?? [];

    if (number) {
      return { text: number, kind: "n" };
    }

    const length = rest.slice(1).search(/[A-Za-z_$0-9"'`/]/);

    return { text: length < 0 ? rest : rest.slice(0, length + 1), kind: null };
  }
}
