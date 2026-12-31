/** The query of a page's address, as Next.js gives it. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** Reads the parameters of a page's address, and writes the ones that hold a list. */
export class PageQuery {
  static value(query: SearchParams, name: string): string | undefined {
    const value = query[name];

    return Array.isArray(value) ? value[0] : value;
  }

  /** The values of a list parameter, separated by commas; `\,` is a comma of a value and `\\` a backslash. */
  static list(query: SearchParams, name: string): string[] {
    const values = (PageQuery.value(query, name) ?? "").match(/(?:\\[\\,]|[^,])+/g) ?? [];

    return values.map((value) => value.replaceAll(/\\([\\,])/g, "$1"));
  }

  /** The list parameter that `list` reads as these values; null for none, which leaves it out of a link. */
  static listValue(values: readonly string[]): string | null {
    return values.map((value) => value.replaceAll(/[\\,]/g, "\\$&")).join(",") || null;
  }
}
