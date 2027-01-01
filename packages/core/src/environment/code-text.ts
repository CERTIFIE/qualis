type Span = { start: number; end: number };

/** The code of a file without its comments, which knows where the strings are. */
export class CodeText {
  /** The code, with spaces in place of the comments: every position is the one it has in the file. */
  readonly text: string;
  private readonly strings: Span[] = [];

  constructor(content: string, tokens: RegExp) {
    this.text = content.replaceAll(tokens, (token: string, ...rest: unknown[]) => {
      const { comment } = rest.at(-1) as { comment?: string };
      const start = rest.at(-3) as number;

      if (comment !== undefined) {
        return token.replaceAll(/[^\n]/g, " ");
      }

      if (!token.startsWith("\\")) {
        this.strings.push({ start, end: start + token.length });
      }

      return token;
    });
  }

  /** True for a position in the plain text of a string; code put in a string is after a brace: `{os.environ["A"]}`. */
  isText(position: number): boolean {
    const string = this.stringAt(position);

    return string !== undefined && !this.text.slice(string.start, position).includes("{");
  }

  /** The string that holds a position, looked for by halves: a file can have many. */
  private stringAt(position: number): Span | undefined {
    let low = 0;
    let high = this.strings.length - 1;

    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const string = this.strings[middle];

      if (!string || position < string.start) {
        high = middle - 1;
      } else if (position >= string.end) {
        low = middle + 1;
      } else {
        return position > string.start ? string : undefined;
      }
    }

    return undefined;
  }
}
