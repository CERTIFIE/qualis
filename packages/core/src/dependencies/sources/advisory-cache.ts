import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Clock } from "./clock.js";

type CacheEntry<T> = {
  key: string;
  fetchedAt: number;
  value: T;
};

/** Answers of the advisory databases on disk, so that a later analysis, offline or in CI, can reuse them. */
export class AdvisoryCache {
  /** Why the cache could not be written, once it could not; it is then no longer written. */
  writeError: string | null = null;

  /** `dir` null: no cache. */
  constructor(
    private readonly dir: string | null,
    private readonly ttlMs: number,
    private readonly clock: Clock,
  ) {}

  async get<T>(key: string): Promise<{ value: T; fetchedAt: number; fresh: boolean } | null> {
    if (!this.dir) {
      return null;
    }

    try {
      const entry = JSON.parse(await readFile(this.file(this.dir, key), "utf8")) as CacheEntry<T>;

      if (entry.key !== key) {
        return null;
      }

      return { value: entry.value, fetchedAt: entry.fetchedAt, fresh: this.clock.now() - entry.fetchedAt < this.ttlMs };
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (!this.dir || this.writeError) {
      return;
    }

    try {
      await mkdir(this.dir, { recursive: true });

      await writeFile(
        this.file(this.dir, key),
        JSON.stringify({ key, fetchedAt: this.clock.now(), value } satisfies CacheEntry<T>),
      );
    } catch (error) {
      this.writeError = (error as Error).message;
    }
  }

  private file(dir: string, key: string): string {
    return path.join(dir, `${createHash("sha256").update(key).digest("hex").slice(0, 40)}.json`);
  }
}
