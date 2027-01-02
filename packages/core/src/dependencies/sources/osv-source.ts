import type { LockedPackage } from "../locked-package.js";
import { CachedQuery } from "./cached-query.js";
import { HttpClient } from "./http-client.js";
import { OsvAdvisory, type OsvVuln } from "./osv-advisory.js";
import { PackageKeys } from "./package-keys.js";
import { SourceError } from "./source-error.js";
import type { SourceOptions } from "./source-options.js";
import type { SourceResult } from "./source-result.js";
import { WorkPool } from "./work-pool.js";

type OsvQuery = { package: { ecosystem: string; name: string }; version: string };
type OsvPage = { vulns?: { id: string }[]; next_page_token?: string };

/** OSV.dev: the ids of the entries of each package in batches, then each entry once. */
export class OsvSource {
  private static readonly API = "https://api.osv.dev/v1";
  private static readonly BATCH = 500;
  private static readonly JSON_HEADERS = { "content-type": "application/json" };

  private readonly http: HttpClient;

  private constructor(private readonly options: SourceOptions) {
    this.http = new HttpClient(options.fetch, options.clock, options.timeoutMs);
  }

  static query(packages: LockedPackage[], options: SourceOptions): Promise<SourceResult> {
    const source = new OsvSource(options);

    return CachedQuery.run(options.cache, "osv", packages, options.offline, (missing, result) =>
      source.queryMissing(missing, result),
    );
  }

  private async queryMissing(missing: LockedPackage[], result: SourceResult): Promise<void> {
    const idsByPackage = new Map<string, string[]>();

    for (let i = 0; i < missing.length; i += OsvSource.BATCH) {
      await this.queryIds(missing.slice(i, i + OsvSource.BATCH), idsByPackage);
    }

    const { details, error } = await this.readEntries([...new Set([...idsByPackage.values()].flat())]);

    for (const p of missing) {
      const entries = (idsByPackage.get(PackageKeys.key(p)) ?? []).map((id) => details.get(id));

      // A package is checked only when every one of its entries could be read.
      if (idsByPackage.has(PackageKeys.key(p)) && entries.every((v): v is OsvVuln => v !== undefined)) {
        result.advisories.set(
          PackageKeys.key(p),
          entries.filter((v) => !v.withdrawn).map((v) => OsvAdvisory.of(v, p)),
        );
      }
    }

    if (error) {
      throw new SourceError(error);
    }
  }

  /** The entry ids of a batch of packages, following the pages of a package with many. */
  private async queryIds(chunk: LockedPackage[], idsByPackage: Map<string, string[]>): Promise<void> {
    const queries: OsvQuery[] = chunk.map((p) => ({
      package: { ecosystem: p.ecosystem, name: p.name },
      version: p.version,
    }));
    const body = (await this.post("querybatch", { queries })) as { results?: OsvPage[] };

    for (const [j, p] of chunk.entries()) {
      const entry = body.results?.[j] ?? {};
      const ids = (entry.vulns ?? []).map((v) => v.id);

      for (let token = entry.next_page_token; token;) {
        const page = (await this.post("query", { ...queries[j], page_token: token })) as OsvPage;

        ids.push(...(page.vulns ?? []).map((v) => v.id));
        token = page.next_page_token;
      }

      idsByPackage.set(PackageKeys.key(p), ids);
    }
  }

  private async post(endpoint: string, body: unknown): Promise<unknown> {
    const response = await this.http.request(`${OsvSource.API}/${endpoint}`, {
      method: "POST",
      headers: OsvSource.JSON_HEADERS,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw await HttpClient.failure(response, "OSV.dev");
    }

    return response.json();
  }

  /** The entries, from the cache when fresh; after the first failure no more are asked for. */
  private async readEntries(ids: string[]): Promise<{ details: Map<string, OsvVuln>; error?: string }> {
    const details = new Map<string, OsvVuln>();
    const errors: string[] = [];

    await WorkPool.run(ids, 8, async (id) => {
      if (errors.length > 0) {
        return;
      }

      const cached = await this.options.cache.get<OsvVuln>(`osv-vuln:${id}`);

      if (cached?.fresh) {
        details.set(id, cached.value);

        return;
      }

      try {
        details.set(id, await this.readEntry(id));
      } catch (e) {
        if (cached) {
          details.set(id, cached.value);
        } else {
          errors.push((e as Error).message);
        }
      }
    });

    return { details, ...(errors[0] !== undefined && { error: errors[0] }) };
  }

  private async readEntry(id: string): Promise<OsvVuln> {
    const response = await this.http.request(`${OsvSource.API}/vulns/${encodeURIComponent(id)}`);

    if (!response.ok) {
      throw await HttpClient.failure(response, "OSV.dev");
    }

    const vuln = (await response.json()) as OsvVuln;

    await this.options.cache.set(`osv-vuln:${id}`, vuln);

    return vuln;
  }
}
