import type { Ecosystem, LockedPackage } from "../locked-package.js";
import type { Advisory } from "./advisory.js";
import { CachedQuery } from "./cached-query.js";
import { GithubAdvisory, type GithubAdvisoryData } from "./github-advisory.js";
import { HttpClient } from "./http-client.js";
import { PackageKeys } from "./package-keys.js";
import { SourceError } from "./source-error.js";
import type { SourceOptions } from "./source-options.js";
import type { SourceResult } from "./source-result.js";
import type { FetchResponse } from "./fetch-like.js";

/** The GitHub Advisory Database: the advisories that affect lists of package versions, page by page. */
export class GithubSource {
  private static readonly API = "https://api.github.com";
  /** Kept well under the URL length GitHub accepts. */
  private static readonly MAX_AFFECTS_LENGTH = 3000;
  private static readonly MAX_AFFECTS = 500;

  private readonly http: HttpClient;
  private readonly headers: Record<string, string>;
  private readonly apiUrl: string;

  private constructor(private readonly options: SourceOptions & { token?: string; apiUrl?: string }) {
    this.http = new HttpClient(options.fetch, options.clock, options.timeoutMs);
    this.apiUrl = options.apiUrl ?? GithubSource.API;

    this.headers = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "qualis",
      ...(options.token && { authorization: `Bearer ${options.token}` }),
    };
  }

  static query(
    packages: LockedPackage[],
    options: SourceOptions & { token?: string; apiUrl?: string },
  ): Promise<SourceResult> {
    const source = new GithubSource(options);

    return CachedQuery.run(options.cache, "github", packages, options.offline, async (missing, result) => {
      for (const ecosystem of ["npm", "NuGet", "RubyGems"] as Ecosystem[]) {
        for (const chunk of GithubSource.chunks(missing.filter((p) => p.ecosystem === ecosystem))) {
          const advisories = await source.advisories(ecosystem, chunk, result);

          for (const p of chunk) {
            result.advisories.set(
              PackageKeys.key(p),
              advisories.map((a) => GithubAdvisory.of(a, p)).filter((a): a is Advisory => a !== null),
            );
          }
        }
      }
    });
  }

  /**
   * The next page of a GitHub answer (`Link: <…>; rel="next"`), only when it is on the API's own origin: the request
   * carries the token, which must never be sent to another host, whatever the answer says.
   */
  static nextPage(link: string | null, apiUrl: string): string | null {
    const next = GithubSource.nextLink(link ?? "");

    if (!next) {
      return null;
    }

    try {
      return new URL(next).origin === new URL(apiUrl).origin ? next : null;
    } catch {
      return null;
    }
  }

  /** The target of the `rel="next"` entry of a Link header, parsed by its separators (no backtracking expression). */
  private static nextLink(header: string): string | undefined {
    for (const entry of header.split(",")) {
      const [target = "", ...params] = entry.split(";").map((part) => part.trim());

      if (params.includes('rel="next"') && target.startsWith("<") && target.endsWith(">")) {
        return target.slice(1, -1);
      }
    }

    return undefined;
  }

  /** The packages in lists short enough for one `affects` parameter. */
  private static chunks(list: LockedPackage[]): LockedPackage[][] {
    const chunks: LockedPackage[][] = [];
    let current: LockedPackage[] = [];
    let length = 0;

    for (const p of list) {
      const item = GithubSource.affects(p).length + 3;

      if (
        current.length > 0 &&
        (length + item > GithubSource.MAX_AFFECTS_LENGTH || current.length >= GithubSource.MAX_AFFECTS)
      ) {
        chunks.push(current);
        current = [];
        length = 0;
      }

      current.push(p);
      length += item;
    }

    if (current.length > 0) {
      chunks.push(current);
    }

    return chunks;
  }

  private static affects(p: LockedPackage): string {
    return encodeURIComponent(`${p.name}@${p.version}`);
  }

  /** Every page of the advisories that affect a list of packages. */
  private async advisories(
    ecosystem: Ecosystem,
    chunk: LockedPackage[],
    result: SourceResult,
  ): Promise<GithubAdvisoryData[]> {
    const advisories: GithubAdvisoryData[] = [];
    let url: string | null =
      `${this.apiUrl}/advisories?ecosystem=${GithubAdvisory.ECOSYSTEM[ecosystem]}&per_page=100&affects=` +
      chunk.map((p) => GithubSource.affects(p)).join(",");

    while (url) {
      const response = await this.get(url, result);

      advisories.push(...((await response.json()) as GithubAdvisoryData[]));
      url = GithubSource.nextPage(response.headers.get("link"), this.apiUrl);
    }

    return advisories;
  }

  /** One page; a token GitHub rejects is dropped, and the page asked for again without it. */
  private async get(url: string, result: SourceResult): Promise<FetchResponse> {
    let response = await this.http.request(url, { headers: this.headers });

    if (response.status === 401 && this.headers["authorization"]) {
      // A token that GitHub rejects (expired, revoked, of another host): go on without it, with the lower limit.
      delete this.headers["authorization"];

      result.notices.push(
        "the GitHub token (GITHUB_TOKEN, GH_TOKEN or QUALIS_GITHUB_TOKEN) was rejected with HTTP 401; the anonymous API was used instead",
      );

      response = await this.http.request(url, { headers: this.headers });
    }

    if (response.ok) {
      return response;
    }

    if ((response.status === 403 || response.status === 429) && response.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      const when = Number.isFinite(reset) && reset > 0 ? ` until ${new Date(reset * 1000).toISOString()}` : "";
      const hint = this.options.token ? "" : "; set GITHUB_TOKEN for a higher limit";

      throw new SourceError(`rate limit exceeded${when}${hint}`);
    }

    throw await HttpClient.failure(response, "GitHub");
  }
}
