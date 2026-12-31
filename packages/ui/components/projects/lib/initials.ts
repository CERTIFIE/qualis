/** The letters that stand for a project in its avatar. */
export class Initials {
  /** The first letters of the first two words (`Web shop`, `WebShop` → `WS`), or the first two of a single one. */
  static of(name: string): string {
    const words = name
      .replaceAll(/[^A-Za-z0-9 ]/g, " ")
      .split(/\s+|(?=[A-Z][a-z])/)
      .filter(Boolean);
    const letters = words.length > 1 ? words.slice(0, 2).map((w) => w.charAt(0)) : [name.slice(0, 2)];

    return letters.join("").toUpperCase();
  }
}
