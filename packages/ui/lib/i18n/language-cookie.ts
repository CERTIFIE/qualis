/** Where the language chosen in this browser is kept. */
export class LanguageCookie {
  static readonly NAME = "qualis-language";
  private static readonly YEAR = 60 * 60 * 24 * 365;

  static write(code: string): void {
    document.cookie = `${LanguageCookie.NAME}=${code}; path=/; max-age=${LanguageCookie.YEAR}; samesite=lax`;
  }
}
