import type { DocsSearchEntry } from "@docs/types/docs-data.ts";
import { Languages, type Language } from "@qualis/i18n";
import { DocsSearch } from "@docs/lib/docs-search.ts";
import { ApiRequest } from "./api-request";

/** The search of the documentation, in the browser: the index comes from the server once. */
export class DocsSearchIndex {
  /** Suggestions shown at most. */
  private static readonly LIMIT = 8;

  /** Loads the index in a language; one that finds nothing when it cannot be loaded. */
  static async load({ code }: Language): Promise<DocsSearch> {
    const query = code === Languages.ENGLISH.code ? "" : `?language=${code}`;
    const entries = await ApiRequest.send(`/api/docs/search${query}`)
      .then((response) => response.json() as Promise<DocsSearchEntry[]>)
      .catch(() => []);

    return new DocsSearch(entries, DocsSearchIndex.LIMIT);
  }
}
