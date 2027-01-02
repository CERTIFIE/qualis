/** Keyword, string, comment, number, type, function call, or plain text. */
export type TokenKind = "k" | "s" | "c" | "n" | "t" | "f" | null;
export type Segment = { text: string; kind: TokenKind };

/** What tells the languages apart: their keywords, how comments look, and the quotes that go over more lines. */
type Syntax = {
  keywords: ReadonlySet<string>;
  /** The start of a comment that goes to the end of the line. */
  lineComment: RegExp;
  blockComment: { start: RegExp; end: string };
  /** The quote of a text over more lines; the other quotes end on their line. */
  template: string | null;
};

/**
 * A small tokenizer for TypeScript, JavaScript, C# and Ruby: keywords, strings, comments, numbers, types and calls. It
 * only colours text; it does not need to be a parser. It goes through a file line by line and remembers the comment or
 * the template a line leaves open. In an ERB template it colours the code in the tags.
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

  private static readonly RUBY_KEYWORDS = new Set(
    (
      "alias and begin break case class def defined do else elsif end ensure extend false for if in include loop module next nil not or " +
      "prepend private protected public raise redo require require_relative rescue retry return self super then true undef unless until " +
      "when while yield attr_accessor attr_reader attr_writer lambda proc"
    ).split(" "),
  );

  private static readonly C_LIKE: Syntax = {
    keywords: Tokenizer.KEYWORDS,
    lineComment: /^\/\//,
    blockComment: { start: /^\/\*/, end: "*/" },
    template: "`",
  };

  private static readonly RUBY: Syntax = {
    keywords: Tokenizer.RUBY_KEYWORDS,
    lineComment: /^#/,
    blockComment: { start: /^=begin\b/, end: "=end" },
    template: null,
  };

  /** What the previous lines left open. */
  private open: "comment" | "template" | null = null;
  /** Whether a tag of an ERB template goes on from the previous line. */
  private isInTag = false;

  private constructor(private readonly syntax: Syntax) {}

  static tokenize(lines: readonly string[], language?: string): Segment[][] {
    const tokenizer = new Tokenizer(language === "ruby" || language === "erb" ? Tokenizer.RUBY : Tokenizer.C_LIKE);

    return lines.map((line) => {
      switch (language) {
        case "erb":
          return tokenizer.template(line);
        case "razor":
          return Tokenizer.razor(line);
        default:
          return tokenizer.line(line);
      }
    });
  }

  /** A line of a Razor page: only what starts with `@` is coloured. */
  private static razor(line: string): Segment[] {
    return line
      .split(/(@\*.*?\*@|(?<![\w@])@\w[\w.]*)/)
      .filter((text) => text !== "")
      .map((text) => {
        if (text.startsWith("@*")) {
          return { text, kind: "c" };
        }

        return { text, kind: /^@\w/.test(text) ? "k" : null };
      });
  }

  /** A line of an ERB template: the code between `<%` and `%>` is coloured, the text around it is not. */
  private template(line: string): Segment[] {
    return line
      .split(/(<%[=-]*|-?%>)/)
      .filter((part) => part !== "")
      .flatMap((part) => {
        if (/^<%[=-]*$|^-?%>$/.test(part)) {
          this.isInTag = part.startsWith("<");

          return [{ text: part, kind: "k" as const }];
        }

        return this.isInTag ? this.line(part) : [{ text: part, kind: null }];
      });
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
      const { end } = this.syntax.blockComment;

      return { text: this.untilClosed(line, line.indexOf(end, at), at, end.length), kind: "c" };
    }

    if (this.open === "template") {
      return { text: this.untilClosed(line, Tokenizer.quote(line, at, "`"), at, 1), kind: "s" };
    }

    return this.comment(line, at) ?? this.text(line, at) ?? this.word(line, at) ?? Tokenizer.other(line, at);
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
    const rest = line.slice(at);

    if (this.syntax.lineComment.test(rest)) {
      return { text: rest, kind: "c" };
    }

    const [start] = this.syntax.blockComment.start.exec(rest) ?? [];

    if (start === undefined) {
      return null;
    }

    this.open = "comment";

    return { text: start, kind: "c" };
  }

  private text(line: string, at: number): Segment | null {
    const quote = line.charAt(at);

    if (quote === this.syntax.template) {
      this.open = "template";

      return { text: quote, kind: "s" };
    }

    if (!['"', "'", "`"].includes(quote)) {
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

  private word(line: string, at: number): Segment | null {
    const [word] = /^[A-Za-z_$][\w$]*/.exec(line.slice(at)) ?? [];

    return word ? { text: word, kind: this.wordKind(word, line[at + word.length]) } : null;
  }

  private wordKind(word: string, next: string | undefined): TokenKind {
    if (this.syntax.keywords.has(word)) {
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

    const length = rest.slice(1).search(/[A-Za-z_$0-9"'`/#]/);

    return { text: length < 0 ? rest : rest.slice(0, length + 1), kind: null };
  }
}
