import { Languages } from "@qualis/i18n";

/** The language the website opens in: every address shows the language it names, but the first page is English. */
export class FirstVisit {
  /**
   * Where the English introduction leads: to the introduction in the language the reader chose, or at the first visit
   * in the browser's. Null when it is English.
   */
  static target(chosen: string | null, accepted: readonly string[]): string | null {
    const { code } = Languages.byCode(chosen) ?? Languages.preferred(accepted.join(","));

    return code === Languages.ENGLISH.code ? null : `${code}/index.html`;
  }
}
