import type { Language } from "./language.js";
import { LocaleFormat } from "./locale-format.js";
import type { Message } from "./plural-forms.js";
import type { MessagePart } from "./message-part.js";

/** The messages of a language, in areas. */
export type Dictionary = Readonly<Record<string, Readonly<Record<string, Message>>>>;

/** The keys of a dictionary: `area.name`. */
export type MessageKey<D extends Dictionary> = {
  [Area in keyof D & string]: `${Area}.${keyof D[Area] & string}`;
}[keyof D & string];

/** The values of the `{name}` of a message. A number is written as the language does, and `count` picks the plural. */
export type MessageParameters = Readonly<Record<string, string | number>>;

/** The texts of a dictionary in its language. */
export class Translator<D extends Dictionary> {
  readonly language: Language;
  private readonly dictionary: Dictionary;
  private readonly numbers: LocaleFormat;
  private readonly plurals: Intl.PluralRules;

  constructor(language: Language, dictionary: D) {
    this.language = language;
    this.dictionary = dictionary;
    this.numbers = new LocaleFormat(language);
    this.plurals = new Intl.PluralRules(language.code);
  }

  /** The text of a key. A name the parameters do not have is an error: a text never shows `{name}`. */
  text(key: MessageKey<D>, parameters: MessageParameters = {}): string {
    return this.filled(key, this.form(key, parameters), parameters);
  }

  private filled(key: string, text: string, parameters: MessageParameters): string {
    return text.replaceAll(/\{(\w+)\}/g, (_, name: string) => {
      const value = parameters[name];

      if (value === undefined) {
        throw new Error(`The message "${key}" needs "${name}"`);
      }

      return typeof value === "number" ? this.numbers.number(value) : value;
    });
  }

  /** The pieces of a text with tags, in order. A parameter never opens a tag: what it holds is text. */
  parts(key: MessageKey<D>, parameters: MessageParameters = {}): MessagePart[] {
    const parts: MessagePart[] = [];
    // The tags are found before the parameters are written.
    const pieces = this.form(key, parameters).split(/<(\w+)>(.*?)<\/\1>/s);

    for (let i = 0; i < pieces.length; i += 3) {
      parts.push({ tag: null, text: pieces[i] ?? "" });

      if (i + 2 < pieces.length) {
        parts.push({ tag: pieces[i + 1] ?? null, text: pieces[i + 2] ?? "" });
      }
    }

    return parts
      .filter(({ tag, text }) => tag !== null || text !== "")
      .map(({ tag, text }) => ({ tag, text: this.filled(key, text, parameters) }));
  }

  private form(key: MessageKey<D>, parameters: MessageParameters): string {
    const [area = "", name = ""] = key.split(/\.(.*)/s);
    const message = this.dictionary[area]?.[name];

    if (message === undefined) {
      throw new Error(`No message "${key}"`);
    }

    if (typeof message === "string") {
      return message;
    }

    return message[this.plurals.select(Number(parameters["count"]))] ?? message.other;
  }
}
