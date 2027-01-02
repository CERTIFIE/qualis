type Set128 = readonly boolean[];

/** A part of an expression with how many times it can repeat. */
interface Part {
  /** The characters it can start with and, when it is one character, all it can match. */
  chars: Set128;
  /** The alternatives of a group; undefined for a character. */
  options?: Part[][];
  min: number;
  max: number;
}

/**
 * Finds the regular expressions that can take a time that doubles with every character of the text (CWE-1333): a
 * repetition inside another in which the same text can be divided in many ways, as in `(a+)+$`. It reads the syntax
 * that JavaScript, .NET and Ruby share; an expression it cannot read has no risk to report.
 */
export class RegexRisk {
  private static readonly SIZE = 128;
  private static readonly CLASSES: Readonly<Record<string, RegExp>> = {
    d: /\d/,
    w: /\w/,
    s: /\s/,
    h: /[\da-f]/i,
  };

  private at = 0;

  private constructor(private readonly source: string) {}

  /** The part of an expression that can take an exponential time; undefined when there is none. */
  static find(source: string): string | undefined {
    const reader = new RegexRisk(source);

    try {
      const options = reader.readOptions();

      return reader.at === source.length && RegexRisk.isRisky(options) ? source : undefined;
    } catch {
      return undefined;
    }
  }

  private static chars(matches: (char: string) => boolean): Set128 {
    return Array.from({ length: RegexRisk.SIZE }, (_, code) => matches(String.fromCharCode(code)));
  }

  private static overlap(a: Set128, b: Set128): boolean {
    return a.some((has, code) => has && b[code]);
  }

  /** Whether one of the alternatives holds a repetition that can divide the same text in many ways. */
  private static isRisky(options: Part[][]): boolean {
    return options.some((parts) =>
      parts.some((part, i) => {
        // Without anything after it, the expression matches at once and never tries again.
        const canFail = parts.slice(i + 1).some((next) => next.min > 0);

        return (
          (canFail && part.max === Infinity && RegexRisk.isAmbiguous(part)) ||
          RegexRisk.isRisky((part.options ?? []).map((option) => [...option, ...(canFail ? [RegexRisk.END] : [])]))
        );
      }),
    );
  }

  /** `$`, `\b` and the like: they match no character and can fail. */
  private static readonly END: Part = { chars: RegexRisk.chars(() => false), min: 1, max: 1 };

  private static isAmbiguous({ options = [] }: Part): boolean {
    return options.some((parts) => RegexRisk.repeatsItself(parts)) || RegexRisk.hasEqualOptions(options);
  }

  /** Whether the same text is both one turn with a longer repetition and two turns: `a+`, `\w+\s?`, `\w+\d`. */
  private static repeatsItself(written: Part[]): boolean {
    const parts = written.flatMap((part) => RegexRisk.withoutGroup(part));

    return parts.some(
      (part, i) =>
        part.max === Infinity &&
        part !== RegexRisk.END &&
        parts.every((other, j) => i === j || other.min === 0 || RegexRisk.overlap(other.chars, part.chars)),
    );
  }

  /** The parts of a group that is matched once, as if its parentheses were not there. */
  private static withoutGroup(part: Part): Part[] {
    const [only, ...others] = part.options ?? [];
    const isPlain = only && others.length === 0 && part.max === 1 && part.min === 1;

    return isPlain ? only.flatMap((inside) => RegexRisk.withoutGroup(inside)) : [part];
  }

  /** Whether two alternatives of one character can match the same one: `(\d|\w)`. */
  private static hasEqualOptions(options: Part[][]): boolean {
    const single = options.flatMap(([only, ...others]) => (only && others.length === 0 ? [only.chars] : []));

    return single.some((chars, i) => single.slice(i + 1).some((other) => RegexRisk.overlap(chars, other)));
  }

  private peek(text: string): boolean {
    return this.source.startsWith(text, this.at);
  }

  private take(text: string): boolean {
    const found = this.peek(text);

    this.at += found ? text.length : 0;

    return found;
  }

  private next(): string {
    const char = this.source[this.at++];

    if (char === undefined) {
      throw new Error("The expression ends too early");
    }

    return char;
  }

  private readOptions(): Part[][] {
    const options = [this.readParts()];

    while (this.take("|")) {
      options.push(this.readParts());
    }

    return options;
  }

  private readParts(): Part[] {
    const parts: Part[] = [];

    while (this.at < this.source.length && !this.peek("|") && !this.peek(")")) {
      const part = this.readPart();

      parts.push(part === RegexRisk.END ? part : this.readRepetition(part));
    }

    return parts;
  }

  private readPart(): Part {
    const char = this.next();

    switch (char) {
      case "(":
        return this.readGroup();
      case "[":
        return this.character(this.readClass());
      case "\\":
        return this.readEscape();
      case "^":
      case "$":
        return RegexRisk.END;
      case ".":
        return this.character(RegexRisk.chars((c) => c !== "\n"));
      default:
        return this.character(RegexRisk.chars((c) => c === char));
    }
  }

  private character(chars: Set128): Part {
    return { chars, min: 1, max: 1 };
  }

  private readGroup(): Part {
    const isAtomic = this.take("?>");
    const isLook = /^\?<?[=!]/.test(this.source.slice(this.at, this.at + 3));

    this.at += /^\?(<?[=!]|:|[a-z-]*:|<[^>]*>|'[^']*')/i.exec(this.source.slice(this.at))?.[0].length ?? 0;

    const options = this.readOptions();

    if (!this.take(")")) {
      throw new Error("A group is not closed");
    }

    if (isLook) {
      return RegexRisk.END;
    }

    const chars = RegexRisk.chars((c) =>
      options.some((parts) => this.starters(parts).some((part) => part.chars[c.charCodeAt(0)])),
    );
    const isOptional = options.some((parts) => parts.every((part) => part.min === 0));

    // What an atomic group matched is never tried again.
    return { chars, ...(!isAtomic && { options }), min: isOptional ? 0 : 1, max: 1 };
  }

  /** The parts an alternative can start with: the first, and those after the parts that can be missing. */
  private starters(parts: Part[]): Part[] {
    const required = parts.findIndex((part) => part.min > 0 && part !== RegexRisk.END);

    return required === -1 ? parts : parts.slice(0, required + 1);
  }

  private readEscape(): Part {
    const char = this.next();

    if (/[bBAzZG]/.test(char)) {
      return RegexRisk.END;
    }

    return this.character(this.escaped(char));
  }

  /** The characters of `\d`, `\W` or `\.`. */
  private escaped(char: string): Set128 {
    const named = RegexRisk.CLASSES[char.toLowerCase()];

    if (named) {
      const isNegative = char !== char.toLowerCase();

      return RegexRisk.chars((c) => named.test(c) !== isNegative);
    }

    // A property, a code or a reference to a group: read as a letter that could be any.
    if (/[pPuxk1-9]/.test(char)) {
      this.at += /^(\{[^}]*\}|<[^>]*>|[\da-f]{2,4})/i.exec(this.source.slice(this.at))?.[0].length ?? 0;

      return RegexRisk.chars((c) => /\w/.test(c));
    }

    const control = ({ n: "\n", r: "\r", t: "\t" } as Record<string, string>)[char] ?? char;

    return RegexRisk.chars((c) => c === control);
  }

  private readClass(): Set128 {
    const isNegative = this.take("^");
    const sets: Set128[] = [];
    let previous: string | undefined;

    do {
      const char = this.next();

      if (char === "\\") {
        sets.push(this.escaped(this.next()));
        previous = undefined;
      } else if (char === "-" && previous !== undefined && !this.peek("]")) {
        const [from, to] = [previous, this.next()];

        sets.push(RegexRisk.chars((c) => c >= from && c <= to));
        previous = undefined;
      } else {
        sets.push(RegexRisk.chars((c) => c === char));
        previous = char;
      }
    } while (!this.take("]"));

    return RegexRisk.chars((c) => sets.some((set) => set[c.charCodeAt(0)]) !== isNegative);
  }

  private readRepetition(part: Part): Part {
    const text = /^(?:[*+?]|\{(\d+)(,(\d*))?\})/.exec(this.source.slice(this.at));

    if (!text) {
      return part;
    }

    this.at += text[0].length;

    const isPossessive = this.take("+");

    this.take("?");

    const [min, max] = this.limits(text);
    const repeated = { ...part, min: Math.min(min, part.min), max };

    return isPossessive ? { chars: part.chars, min: repeated.min, max: 1 } : repeated;
  }

  private limits([text, from, comma, to]: RegExpExecArray): [min: number, max: number] {
    if (from === undefined) {
      return [text === "+" ? 1 : 0, text === "?" ? 1 : Infinity];
    }

    if (comma === undefined) {
      return [Number(from), Number(from)];
    }

    return [Number(from), to ? Number(to) : Infinity];
  }
}
