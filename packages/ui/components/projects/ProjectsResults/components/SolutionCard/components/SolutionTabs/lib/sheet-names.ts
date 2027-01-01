/** The names on the sheets: short, as they stand side by side. */
export class SheetNames {
  private static readonly SCOPE = /^@[^/]+\//;

  /**
   * The names without the npm scope (`@acme/`) when all those that have one have the same; as they are when that would
   * give two projects one name.
   */
  static of(names: string[]): string[] {
    const scopes = new Set(names.flatMap((name) => SheetNames.SCOPE.exec(name)?.[0] ?? []));
    const short = names.map((name) => name.replace(SheetNames.SCOPE, ""));

    return scopes.size === 1 && new Set(short).size === names.length ? short : names;
  }
}
