import { Translator, type Language, type MessageKey, type MessageParameters, type MessagePart } from "@qualis/i18n";
import { Format } from "../format";
import type { UiDictionary } from "./dictionaries";

/** The key of a text of the UI: `area.name`, as in `dictionaries/en`. */
export type UiKey = MessageKey<UiDictionary>;

/** The UI in a language: its texts, and its numbers, durations and dates. */
export class I18n {
  readonly language: Language;
  readonly dictionary: UiDictionary;
  readonly format: Format;
  private readonly translator: Translator<UiDictionary>;

  constructor(language: Language, dictionary: UiDictionary) {
    this.language = language;
    this.dictionary = dictionary;
    this.translator = new Translator(language, dictionary);
    this.format = new Format(this.translator);
  }

  /** The text of a key; it can be taken out of its object: `const { t } = useI18n()`. */
  readonly t = (key: UiKey, parameters?: MessageParameters): string => this.translator.text(key, parameters);

  /** The pieces of a text with tags; `Rich` draws them. */
  readonly parts = (key: UiKey, parameters?: MessageParameters): MessagePart[] =>
    this.translator.parts(key, parameters);
}
