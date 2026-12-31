import type { Language } from "./language.js";
import type { Message, PluralForms } from "./plural-forms.js";
import type { Dictionary } from "./translator.js";

/** Compares a translated dictionary with the English one. */
export class DictionaryCheck {
  /** What is wrong in a translation: missing or unknown keys, other parameters or tags, plural forms it lacks. */
  static problems(english: Dictionary, translated: Dictionary, language: Language): string[] {
    const source = DictionaryCheck.messages(english);
    const target = DictionaryCheck.messages(translated);

    return [
      ...[...source.keys()].filter((key) => !target.has(key)).map((key) => `${key}: missing`),
      ...[...target].flatMap(([key, message]) => {
        const original = source.get(key);

        return original === undefined
          ? [`${key}: not in English`]
          : DictionaryCheck.differences(original, message, language).map((problem) => `${key}: ${problem}`);
      }),
    ];
  }

  private static messages(dictionary: Dictionary): Map<string, Message> {
    return new Map(
      Object.entries(dictionary).flatMap(([area, messages]) =>
        Object.entries(messages).map(([name, message]): [string, Message] => [`${area}.${name}`, message]),
      ),
    );
  }

  private static differences(original: Message, translated: Message, language: Language): string[] {
    if ((typeof original === "string") !== (typeof translated === "string")) {
      return ["plural in one language only"];
    }

    const expected = DictionaryCheck.marks(DictionaryCheck.main(original));
    const forms = typeof translated === "string" ? { other: translated } : translated;
    const problems = Object.entries(forms)
      .filter(([, text]: [string, string]) => text.trim() === "" || !DictionaryCheck.hasMarks(text, expected))
      .map(([form]) => `other parameters or tags than in English, or no text (${form})`);

    return typeof translated === "string"
      ? problems
      : [...problems, ...DictionaryCheck.missingForms(translated, language)];
  }

  private static missingForms(forms: PluralForms, language: Language): string[] {
    const { pluralCategories } = new Intl.PluralRules(language.code).resolvedOptions();
    // Spanish and Italian use "many" only from a million on, where "other" reads as well.
    const needed = pluralCategories.filter((category) => category !== "many" || pluralCategories.includes("few"));

    return needed.filter((category) => forms[category] === undefined).map((category) => `no form for "${category}"`);
  }

  private static main(message: Message): string {
    return typeof message === "string" ? message : message.other;
  }

  /** The parameters and the tags of a text. */
  private static marks(text: string): string[] {
    return [...text.matchAll(/\{\w+\}|<\/?\w+>/g)].map(([mark]) => mark).sort();
  }

  /** A form of a plural may leave out the count: "the only project". */
  private static hasMarks(text: string, expected: readonly string[]): boolean {
    const without = (marks: readonly string[]) => marks.filter((mark) => mark !== "{count}").join(" ");

    return without(DictionaryCheck.marks(text)) === without(expected);
  }
}
