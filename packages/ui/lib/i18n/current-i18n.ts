import { Languages, type Language } from "@qualis/i18n";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { Dictionaries } from "./dictionaries";
import { I18n } from "./i18n";
import { LanguageCookie } from "./language-cookie";

/**
 * The language of the request: the one the reader chose, which is in a cookie so that the first page already has it, else
 * the first of the browser's that Qualis has, else English.
 */
export class CurrentI18n {
  static readonly read = cache(async (): Promise<I18n> => {
    const language = await CurrentI18n.language();

    return new I18n(language, await Dictionaries.of(language));
  });

  private static async language(): Promise<Language> {
    const chosen = Languages.byCode((await cookies()).get(LanguageCookie.NAME)?.value);

    return chosen ?? Languages.preferred((await headers()).get("accept-language"));
  }
}
