/** The language chosen on the website, kept in the browser: its first page opens in it (website/lib/first-visit.ts). */
export class ChosenLanguage {
  private static readonly KEY = "qualis-language";

  static read(): string | null {
    try {
      return localStorage.getItem(ChosenLanguage.KEY);
    } catch {
      return null;
    }
  }

  static write(code: string): void {
    try {
      localStorage.setItem(ChosenLanguage.KEY, code);
    } catch {
      // Storage can be unavailable (private mode, file:// pages): the address of the page has the language all the same.
    }
  }
}
