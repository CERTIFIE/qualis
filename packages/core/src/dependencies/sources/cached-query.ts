import type { LockedPackage } from "../locked-package.js";
import type { Advisory } from "./advisory.js";
import type { AdvisoryCache } from "./advisory-cache.js";
import { PackageKeys } from "./package-keys.js";
import type { SourceResult } from "./source-result.js";

/** Queries the packages a source has no fresh cached answer for, into `result`. */
export type PackageQuery = (missing: LockedPackage[], result: SourceResult) => Promise<void>;

/**
 * A source's answers through the cache: packages whose cached answer is fresh are served from the cache; the others
 * are queried; when the query fails (or offline), stale cached answers are used and reported.
 */
export class CachedQuery {
  private readonly result: SourceResult = { advisories: new Map(), fromCache: 0, notices: [] };
  private readonly missing: LockedPackage[] = [];
  private readonly stale = new Map<string, { value: Advisory[]; fetchedAt: number }>();

  private constructor(
    private readonly cache: AdvisoryCache,
    private readonly prefix: string,
  ) {}

  static async run(
    cache: AdvisoryCache,
    prefix: string,
    packages: LockedPackage[],
    offline: boolean,
    query: PackageQuery,
  ): Promise<SourceResult> {
    const run = new CachedQuery(cache, prefix);

    await run.readCache(packages);

    if (run.missing.length === 0) {
      return run.result;
    }

    if (offline) {
      run.result.error = "offline mode";
    } else {
      await run.query(query);
    }

    run.useStale();

    return run.result;
  }

  private async readCache(packages: LockedPackage[]): Promise<void> {
    for (const p of packages) {
      const key = PackageKeys.key(p);
      const hit = await this.cache.get<Advisory[]>(`${this.prefix}:${key}`);

      if (hit?.fresh) {
        this.result.advisories.set(key, hit.value);
        this.result.fromCache++;
        continue;
      }

      if (hit) {
        this.stale.set(key, hit);
      }

      this.missing.push(p);
    }
  }

  /** Queries the missing packages and caches the answers it got, also when the query failed part of the way. */
  private async query(query: PackageQuery): Promise<void> {
    try {
      await query(this.missing, this.result);
    } catch (error) {
      this.result.error = (error as Error).message;
    }

    for (const p of this.missing) {
      const key = PackageKeys.key(p);
      const found = this.result.advisories.get(key);

      if (found) {
        await this.cache.set(`${this.prefix}:${key}`, found);
      }
    }
  }

  /** Stale cached answers for the packages the query did not answer. */
  private useStale(): void {
    for (const p of this.missing) {
      const key = PackageKeys.key(p);
      const old = this.stale.get(key);

      if (old && !this.result.advisories.has(key)) {
        this.result.advisories.set(key, old.value);
        this.result.fromCache++;
        this.result.staleSince = Math.min(this.result.staleSince ?? Infinity, old.fetchedAt);
      }
    }
  }
}
