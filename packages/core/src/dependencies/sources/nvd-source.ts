import { HttpClient } from "./http-client.js";
import { NvdCve, type NvdCveData } from "./nvd-cve.js";
import type { NvdRecord } from "./nvd-record.js";
import { SourceError } from "./source-error.js";
import type { SourceOptions } from "./source-options.js";

/** What NVD gave for a list of CVEs. */
export type NvdResult = {
  records: Map<string, NvdRecord>;
  fromCache: number;
  staleSince?: number;
  error?: string;
  /** The CVEs without a record. */
  missing: string[];
};

/**
 * Reads the NVD records of CVEs. NVD indexes products by CPE, not by package-manager name, so it is
 * asked about the CVEs found by the other sources: it confirms them and adds the CVSS score and CWEs.
 * Its public rate limit is 5 requests in 30 seconds (50 with an API key).
 */
export class NvdSource {
  private static readonly API = "https://services.nvd.nist.gov/rest/json/cves/2.0";

  private readonly http: HttpClient;
  /** Milliseconds between two requests, to stay under the rate limit. */
  private readonly interval: number;
  private readonly records = new Map<string, NvdRecord>();
  private fromCache = 0;
  private staleSince: number | undefined;
  private error: string | undefined;
  /** When the last request was sent. */
  private last = 0;

  private constructor(private readonly options: SourceOptions & { apiKey?: string }) {
    this.http = new HttpClient(options.fetch, options.clock, options.timeoutMs);
    this.interval = options.apiKey ? 700 : 6500;
  }

  static async query(cves: string[], options: SourceOptions & { apiKey?: string }): Promise<NvdResult> {
    const source = new NvdSource(options);

    for (const id of cves) {
      await source.read(id);
    }

    return {
      records: source.records,
      fromCache: source.fromCache,
      ...(source.staleSince !== undefined && { staleSince: source.staleSince }),
      ...(source.error && { error: source.error }),
      missing: cves.filter((c) => !source.records.has(c)),
    };
  }

  /** A record from the cache when fresh, else from NVD; a stale cached one when NVD cannot be asked. */
  private async read(id: string): Promise<void> {
    const cached = await this.options.cache.get<NvdRecord>(`nvd:${id}`);

    if (cached?.fresh) {
      this.records.set(id, cached.value);
      this.fromCache++;

      return;
    }

    if (this.options.offline) {
      this.error = "offline mode";
    } else if (!this.error) {
      try {
        const record = await this.fetchRecord(id);

        this.records.set(id, record);
        await this.options.cache.set(`nvd:${id}`, record);

        return;
      } catch (e) {
        this.error = (e as Error).message;
      }
    }

    if (cached) {
      this.records.set(id, cached.value);
      this.fromCache++;
      this.staleSince = Math.min(this.staleSince ?? Infinity, cached.fetchedAt);
    }
  }

  /** Asks NVD about a CVE, after the wait the rate limit needs. */
  private async fetchRecord(id: string): Promise<NvdRecord> {
    const clock = this.http.clock;
    const wait = this.last + this.interval - clock.now();

    if (wait > 0) {
      if (clock.now() + wait >= this.http.deadline) {
        throw new SourceError("time limit reached");
      }

      await clock.sleep(wait);
    }

    this.last = clock.now();

    const response = await this.http.request(`${NvdSource.API}?cveId=${encodeURIComponent(id)}`, {
      headers: { "user-agent": "qualis", ...(this.options.apiKey && { apiKey: this.options.apiKey }) },
    });

    if (!response.ok) {
      throw await HttpClient.failure(response, "NVD");
    }

    const body = (await response.json()) as { vulnerabilities?: { cve: NvdCveData }[] };
    const cve = body.vulnerabilities?.[0]?.cve;

    return cve ? NvdCve.record(cve) : { id, status: "Not in NVD", cwes: [], references: [] };
  }
}
