import { Translator, type Language, type MessageKey, type MessageParameters } from "@qualis/i18n";
import type { DocsTexts } from "../types/docs-texts.ts";

/** The texts of the documentation components in a language. */
export class DocsI18n {
  readonly language: Language;
  private readonly translator: Translator<DocsTexts>;

  constructor(language: Language, texts: DocsTexts) {
    this.language = language;
    this.translator = new Translator(language, texts);
  }

  /** The text of a key (`page.next`); it can be taken out of its object. */
  readonly t = (key: MessageKey<DocsTexts>, parameters?: MessageParameters): string =>
    this.translator.text(key, parameters);
}
