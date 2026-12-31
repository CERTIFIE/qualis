/**
 * The canonical form of a JSON value (RFC 8785, JSON Canonicalization Scheme): no white space and the keys of every
 * object in UTF-16 order, so that the same data always give the same text however the file is formatted.
 */
export class CanonicalJson {
  /** The canonical text of a value; keys without a value are left out, as `JSON.stringify` does. */
  static of(value: unknown): string {
    if (Array.isArray(value)) {
      return `[${value.map((item) => CanonicalJson.of(item ?? null)).join(",")}]`;
    }

    if (value !== null && typeof value === "object") {
      const members = Object.entries(value)
        .filter(([, member]) => member !== undefined)
        .sort(([a], [b]) => CanonicalJson.compareKeys(a, b))
        .map(([key, member]) => `${JSON.stringify(key)}:${CanonicalJson.of(member)}`);

      return `{${members.join(",")}}`;
    }

    // The numbers and strings of ECMAScript are the ones RFC 8785 prescribes.
    return JSON.stringify(value);
  }

  /** The order of the UTF-16 code units, which does not depend on the language of the system. */
  private static compareKeys(a: string, b: string): number {
    if (a === b) {
      return 0;
    }

    return a < b ? -1 : 1;
  }
}
