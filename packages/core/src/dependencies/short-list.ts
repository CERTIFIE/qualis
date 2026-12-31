/** Lists of names in messages: the first few, and an ellipsis for the others. */
export class ShortList {
  /** The first `max` items joined by commas, followed by `, …` when there are more. */
  static of(items: readonly string[], max: number): string {
    const more = items.length > max ? ", …" : "";

    return `${items.slice(0, max).join(", ")}${more}`;
  }
}
