/** Work over many items with a limit of items in flight. */
export class WorkPool {
  /** Runs `work` over the items with at most `limit` in flight. */
  static async run<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
    const queue = [...items];

    await Promise.all(
      Array.from({ length: Math.min(limit, items.length) }, async () => {
        for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
          await work(item);
        }
      }),
    );
  }
}
