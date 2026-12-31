import english from "@docs/dictionaries/en/interface.json";
import type { DocsTexts } from "@docs/types/docs-texts.ts";
import { Languages, type Language } from "@qualis/i18n";

/** The texts of the documentation components, which the UI shows too: `docs/dictionaries/<language>/interface.json`. */
export class DocsDictionaries {
  static readonly ENGLISH: DocsTexts = english;

  /** The texts in a language; the ones it does not have are in English. */
  static async of({ code: language }: Language): Promise<DocsTexts> {
    if (language === Languages.ENGLISH.code) {
      return english;
    }

    const file = (await import(`../../../docs/dictionaries/${language}/interface.json`)) as {
      default: Partial<DocsTexts>;
    };

    return { ...english, ...file.default };
  }
}
