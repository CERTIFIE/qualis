// Types, errors, cache and helpers shared by the vulnerability sources.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Ecosystem, LockedPackage } from "./lockfiles.js";

export type SourceId = "osv" | "github" | "nvd";

export type AdvisorySeverity = "critical" | "high" | "medium" | "low";

export const SOURCE_NAMES: Record<SourceId, string> = {
  osv: "OSV.dev",
  github: "GitHub Advisory Database",
  nvd: "NIST NVD",
};

/** One advisory of one source about one package version, in a common shape. */
export interface Advisory {
  source: SourceId;
  id: string;
  aliases: string[];
  summary?: string;
  severity?: AdvisorySeverity;
  cvss?: { version: string; score?: number; vector?: string };
  /** Affected versions of the package, as text. */
  affected?: string;
  /** First version that fixes the package; null: no fixed version exists; absent: unknown. */
  fixed?: string | null;
  url?: string;
  references: string[];
  cwes?: string[];
  published?: string;
  /** Malicious package (OSV `MAL-` entries), not a vulnerability in a legitimate one. */
  malicious?: boolean;
}

/** What NVD says about a CVE. */
export interface NvdRecord {
  id: string;
  status: string;
  summary?: string;
  severity?: AdvisorySeverity;
  cvss?: { version: string; score?: number; vector?: string };
  cwes: string[];
  published?: string;
  references: string[];
}

export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export class SourceError extends Error {}

interface CacheEntry<T> {
  key: string;
  fetchedAt: number;
  value: T;
}

/** Answers of the advisory databases on disk, so that a later analysis, offline or in CI, can reuse them. */
export class AdvisoryCache {
  writeError: string | null = null;
  constructor(
    private readonly dir: string | null,
    private readonly ttlMs: number,
  ) {}

  private file(key: string): string {
    return path.join(this.dir!, `${createHash("sha256").update(key).digest("hex").slice(0, 40)}.json`);
  }

  async get<T>(key: string): Promise<{ value: T; fetchedAt: number; fresh: boolean } | null> {
    if (!this.dir) {
      return null;
    }

    try {
      const entry = JSON.parse(await readFile(this.file(key), "utf8")) as CacheEntry<T>;

      if (entry.key !== key) {
        return null;
      }

      return { value: entry.value, fetchedAt: entry.fetchedAt, fresh: Date.now() - entry.fetchedAt < this.ttlMs };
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
      await writeFile(this.file(key), JSON.stringify({ key, fetchedAt: Date.now(), value } satisfies CacheEntry<T>));
    } catch (error) {
      this.writeError = (error as Error).message;
    }
  }
}

export const packageKey = (p: { ecosystem: Ecosystem; name: string; version: string }) =>
  `${p.ecosystem}:${p.ecosystem === "NuGet" ? p.name.toLowerCase() : p.name}@${p.version}`;

export const sameName = (ecosystem: Ecosystem, a: string, b: string) => (ecosystem === "NuGet" ? a.toLowerCase() === b.toLowerCase() : a === b);

export function severityOf(text: unknown): AdvisorySeverity | undefined {
  const s = typeof text === "string" ? text.toLowerCase() : "";

  if (s === "critical" || s === "high" || s === "low") {
    return s;
  }

  if (s === "medium" || s === "moderate") {
    return "medium";
  }

  return undefined;
}

/** Result of a source for a list of packages. */
export interface SourceResult {
  /** Advisories per package key; a package without an entry was not checked. */
  advisories: Map<string, Advisory[]>;
  fromCache: number;
  /** Oldest cached answer used past its lifetime (source not reachable or offline), ms since epoch. */
  staleSince?: number;
  error?: string;
  /** Things the person must know about how the source was queried (e.g. a rejected token). */
  notices: string[];
}

/**
 * Packages whose cached answer is fresh are served from the cache; the others are queried; when the
 * query fails (or offline), stale cached answers are used and reported.
 */
export async function withCache(
  cache: AdvisoryCache,
  prefix: string,
  packages: LockedPackage[],
  offline: boolean,
  query: (missing: LockedPackage[], result: SourceResult) => Promise<void>,
): Promise<SourceResult> {
  const result: SourceResult = { advisories: new Map(), fromCache: 0, notices: [] };
  const missing: LockedPackage[] = [];
  const stale = new Map<string, { value: Advisory[]; fetchedAt: number }>();

  for (const p of packages) {
    const hit = await cache.get<Advisory[]>(`${prefix}:${packageKey(p)}`);

    if (hit?.fresh) {
      result.advisories.set(packageKey(p), hit.value);
      result.fromCache++;
    } else {
      if (hit) {
        stale.set(packageKey(p), hit);
      }

      missing.push(p);
    }
  }

  if (missing.length > 0) {
    if (offline) {
      result.error = "offline mode";
    } else {
      try {
        await query(missing, result);
      } catch (error) {
        result.error = (error as Error).message;
      }

      for (const p of missing) {
        const found = result.advisories.get(packageKey(p));

        if (found) {
          await cache.set(`${prefix}:${packageKey(p)}`, found);
        }
      }
    }

    for (const p of missing) {
      const key = packageKey(p);

      if (result.advisories.has(key)) {
        continue;
      }

      const old = stale.get(key);

      if (old) {
        result.advisories.set(key, old.value);
        result.fromCache++;
        result.staleSince = Math.min(result.staleSince ?? Infinity, old.fetchedAt);
      }
    }
  }

  return result;
}

export interface SourceOptions {
  fetch: FetchLike;
  cache: AdvisoryCache;
  offline: boolean;
  timeoutMs: number;
}
