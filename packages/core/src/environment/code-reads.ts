import { LineIndex } from "@qualis/plugin-api";
import { CodeText } from "./code-text.js";
import type { EnvironmentLanguage } from "./environment-language.js";
import type { EnvironmentRead } from "./environment-read.js";

/** Finds where the code of a file reads environment variables. Defaults are recognised, never kept. */
export class CodeReads {
  /** How much of the code around a read is looked at. */
  private static readonly AROUND = 2000;

  private static readonly QUOTED = /^\s*(["'`])([A-Za-z_]\w*)\1/;
  private static readonly PLAIN = /^[A-Za-z_]\w*/;
  /** The variable is set, not read, or the word is a method of the object. */
  private static readonly NOT_READ = /^\s*(?:\]\s*)?(?:=(?![=>])|\()/;
  private static readonly DELETED = /\bdelete\s+$/;

  /** What is used in place of a missing value; not an empty one, which only pleases the compiler, nor an error. */
  private static readonly VALUE = String.raw`\s*(?!(["'\`])\1|(?:null|undefined|None|nil|throw|raise|panic)\b|\))\S`;
  /** After a quoted name: a second argument, which in .NET says where to look. */
  private static readonly ARGUMENT = new RegExp(
    String.raw`^["'\`]\s*,(?!\s*EnvironmentVariableTarget\b)${CodeReads.VALUE}`,
  );
  /** After the name: an operator, also after the calls that change the value. */
  private static readonly OPERATOR = new RegExp(
    String.raw`^[\s)\]!]*(?:\??\.\w+\([^()]*\)[\s)\]!]*)?(?:\?\?=?|\|\|=?|\?:|\bor\b)${CodeReads.VALUE}`,
  );

  /** `{ A, B: b = "x" } =`, before the object of the environment. */
  private static readonly DESTRUCTURED = /\{([^{}]*)\}\s*(?::[^=;{}]*)?=\s*$/;
  private static readonly PROPERTY = /^(["']?)([A-Za-z_]\w*)\1\s*(?::\s*\w+\s*)?(=.*)?$/s;
  private static readonly PROPERTY_DEFAULT = new RegExp(`^=${CodeReads.VALUE}`);
  /** The object is copied for another program, set or described: nothing of this one is read. */
  private static readonly NOT_USED = /(?:\.\.\.\s*|\btypeof\s+)$/;

  private readonly code: CodeText;
  private readonly lines: LineIndex;
  private readonly reads: EnvironmentRead[] = [];

  private constructor(
    content: string,
    private readonly language: EnvironmentLanguage,
  ) {
    this.code = new CodeText(content, language.tokens);
    this.lines = new LineIndex(content);
  }

  static find(content: string, language: EnvironmentLanguage): EnvironmentRead[] {
    return new CodeReads(content, language).all();
  }

  private all(): EnvironmentRead[] {
    const { calls, members, whole } = this.language;

    for (const { start, end } of this.matches(calls)) {
      const [quoted, , name] = CodeReads.QUOTED.exec(this.after(end)) ?? [];

      if (quoted !== undefined && name !== undefined) {
        this.named(name, start, end + quoted.length);
      } else {
        this.add(null, start, false);
      }
    }

    for (const { start, end } of this.matches(members)) {
      const [name] = CodeReads.PLAIN.exec(this.after(end)) ?? [];

      if (name !== undefined) {
        this.named(name, start, end + name.length);
      }
    }

    for (const { start, end } of this.matches(whole)) {
      this.object(start, end);
    }

    return this.reads;
  }

  /** Where a pattern matches code: not a comment, nor the text of a string. */
  private matches(pattern: RegExp | undefined): { start: number; end: number }[] {
    return pattern
      ? [...this.code.text.matchAll(pattern)]
          .map((m) => ({ start: m.index, end: m.index + m[0].length }))
          .filter(({ start }) => !this.code.isText(start))
      : [];
  }

  private named(name: string, start: number, end: number): void {
    const before = this.before(start);
    const after = this.after(end);

    if (CodeReads.NOT_READ.test(after) || CodeReads.DELETED.test(before)) {
      return;
    }

    // `!process.env.A || …` is a check, not a default.
    const isCheck = /!\s*$/.test(before);
    // From the last character of the name: the quote, when it is an argument of a call.
    const hasDefault =
      CodeReads.ARGUMENT.test(this.after(end - 1)) ||
      (!isCheck && CodeReads.OPERATOR.test(after)) ||
      (this.language.fallback?.test(after) ?? false);

    this.add(name, start, hasDefault);
  }

  /** The whole environment: its variables are named when it is destructured. */
  private object(start: number, end: number): void {
    const before = this.before(start);

    if (CodeReads.NOT_USED.test(before) || CodeReads.NOT_READ.test(this.after(end))) {
      return;
    }

    const body = CodeReads.DESTRUCTURED.exec(before)?.[1];

    if (body === undefined) {
      this.add(null, start, false);

      return;
    }

    const from = start - before.length + before.lastIndexOf(`{${body}}`) + 1;
    let offset = 0;

    for (const part of body.split(",")) {
      const [, , name, value] = CodeReads.PROPERTY.exec(part.trim()) ?? [];

      if (name !== undefined) {
        const at = from + offset + part.indexOf(name);

        this.add(name, at, value !== undefined && CodeReads.PROPERTY_DEFAULT.test(value));
      } else if (part.trim().startsWith("...")) {
        this.add(null, from + offset, false);
      }

      offset += part.length + 1;
    }
  }

  private add(name: string | null, position: number, hasDefault: boolean): void {
    this.reads.push({ name, line: this.lines.lineOf(position), kind: "code", hasDefault });
  }

  private before(position: number): string {
    return this.code.text.slice(Math.max(0, position - CodeReads.AROUND), position);
  }

  private after(position: number): string {
    return this.code.text.slice(position, position + CodeReads.AROUND);
  }
}
