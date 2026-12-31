/**
 * A value of a parsed JSON report, read without assuming its shape: a missing member is an empty node, a member of
 * the wrong type reads as missing, so that a report written by another tool gives no data instead of a crash.
 */
export class JsonNode {
  constructor(readonly value: unknown) {}

  /** Whether the value is there (not undefined or null). */
  get exists(): boolean {
    return this.value !== undefined && this.value !== null;
  }

  /** Whether the value is an array. */
  get isArray(): boolean {
    return Array.isArray(this.value);
  }

  /** A member of an object, or an item of an array by its index. */
  get(key: string | number): JsonNode {
    if (Array.isArray(this.value)) {
      const items: unknown[] = this.value;

      return new JsonNode(typeof key === "number" ? items[key] : undefined);
    }

    const value: unknown =
      typeof this.value === "object" && this.value !== null ? Reflect.get(this.value, key) : undefined;

    return new JsonNode(value);
  }

  /** The items of an array (none for another value). */
  items(): JsonNode[] {
    if (!Array.isArray(this.value)) {
      return [];
    }

    const items: unknown[] = this.value;

    return items.map((item) => new JsonNode(item));
  }

  /** The members of an object, by key (none for another value). */
  entries(): Array<[string, JsonNode]> {
    if (typeof this.value !== "object" || this.value === null || Array.isArray(this.value)) {
      return [];
    }

    return Object.entries(this.value).map(([key, value]: [string, unknown]) => [key, new JsonNode(value)]);
  }

  /** The value if it is a string. */
  string(): string | undefined {
    return typeof this.value === "string" ? this.value : undefined;
  }

  /** The value if it is a number. */
  number(): number | undefined {
    return typeof this.value === "number" ? this.value : undefined;
  }
}
