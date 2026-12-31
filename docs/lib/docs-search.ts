import type { DocsSearchEntry } from "../types/docs-data.ts";

/** The search of the documentation, the same in both hosts. */
export class DocsSearch {
  private readonly entries: readonly DocsSearchEntry[];
  private readonly limit: number;

  constructor(entries: readonly DocsSearchEntry[], limit = 12) {
    this.entries = entries;
    this.limit = limit;
  }

  /**
   * The entries whose title or text contain every word of the query, those that match in the title first; the pages
   * themselves for an empty query.
   */
  find(query: string): DocsSearchEntry[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      return this.entries.filter((e) => e.kind === "page").slice(0, this.limit);
    }

    return this.entries
      .map((entry) => ({ entry, score: DocsSearch.score(entry, words) }))
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.limit)
      .map((hit) => hit.entry);
  }

  /** 0 when a word is missing; otherwise 3 for each word in the title, 1 for each elsewhere, 2 more for a title that
   * starts with the first word. */
  private static score(entry: DocsSearchEntry, words: readonly string[]): number {
    const title = entry.title.toLowerCase();
    const all = `${title} ${entry.text.toLowerCase()}`;

    if (!words.every((w) => all.includes(w))) {
      return 0;
    }

    const first = words[0] ?? "";

    return words.reduce((s, w) => s + (title.includes(w) ? 3 : 1), 0) + (title.startsWith(first) ? 2 : 0);
  }
}
