import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Ecosystem, LockedPackage } from "./lockfiles.js";
import { compareVersions, inGithubRange, osvFix, osvRangeText, type OsvEvent } from "./versions.js";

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

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface HttpContext {
  fetch: FetchLike;
  /** Time (ms since epoch) after which the source gives up. */
  deadline: number;
}

function networkHint(error: Error): string {
  const proxy = process.env["HTTPS_PROXY"] ?? process.env["https_proxy"];
  const cause = (error as Error & { cause?: { message?: string; code?: string } }).cause;
  const detail = cause?.code ?? cause?.message;
  const hint = proxy && !process.env["NODE_USE_ENV_PROXY"] ? " (HTTPS_PROXY is set: Node.js uses it only with NODE_USE_ENV_PROXY=1)" : "";

  return `${error.message}${detail ? ` (${detail})` : ""}${hint}`;
}

/** One HTTP request, retried on 429 and 5xx within the deadline. */
async function request(ctx: HttpContext, url: string, init: Parameters<FetchLike>[1] = {}): Promise<Awaited<ReturnType<FetchLike>>> {
  for (let attempt = 0; ; attempt++) {
    const left = ctx.deadline - Date.now();

    if (left <= 0) {
      throw new SourceError("time limit reached");
    }

    let response;

    try {
      response = await ctx.fetch(url, { ...init, signal: AbortSignal.timeout(Math.min(left, 30_000)) });
    } catch (error) {
      if (attempt < 2 && ctx.deadline - Date.now() > 2000) {
        await sleep(1000 * (attempt + 1));
        continue;
      }

      throw new SourceError(`not reachable: ${networkHint(error as Error)}`);
    }

    if (response.ok) {
      return response;
    }

    const retryAfter = Number(response.headers.get("retry-after"));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (attempt + 1);

    if ((response.status === 429 || response.status >= 500) && attempt < 3 && Date.now() + wait < ctx.deadline) {
      await sleep(wait);
      continue;
    }

    return response;
  }
}

async function failure(response: Awaited<ReturnType<FetchLike>>, what: string): Promise<SourceError> {
  let body = "";

  try {
    body = (await response.text()).slice(0, 200).replace(/\s+/g, " ");
  } catch {
    // no body
  }

  return new SourceError(`${what} answered HTTP ${response.status}${body ? `: ${body}` : ""}`);
}

/** Runs `work` over the items with at most `limit` in flight. */
async function pool<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        await work(items[next++]!);
      }
    }),
  );
}

const packageKey = (p: { ecosystem: Ecosystem; name: string; version: string }) =>
  `${p.ecosystem}:${p.ecosystem === "NuGet" ? p.name.toLowerCase() : p.name}@${p.version}`;

export { packageKey };

const sameName = (ecosystem: Ecosystem, a: string, b: string) => (ecosystem === "NuGet" ? a.toLowerCase() === b.toLowerCase() : a === b);

function severityOf(text: unknown): AdvisorySeverity | undefined {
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
async function withCache(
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

// ---------------------------------------------------------------------------
// OSV.dev
// ---------------------------------------------------------------------------

interface OsvVuln {
  id: string;
  modified?: string;
  published?: string;
  withdrawn?: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: { type: string; score: string }[];
  affected?: {
    package?: { ecosystem?: string; name?: string };
    ranges?: { type: string; events: OsvEvent[] }[];
    versions?: string[];
    database_specific?: { severity?: string };
    ecosystem_specific?: { severity?: string };
  }[];
  references?: { type?: string; url: string }[];
  database_specific?: { severity?: string; cwe_ids?: string[] };
}

export interface SourceOptions {
  fetch: FetchLike;
  cache: AdvisoryCache;
  offline: boolean;
  timeoutMs: number;
}

/** Normalises an OSV entry for one package version. */
export function fromOsv(vuln: OsvVuln, pkg: { ecosystem: Ecosystem; name: string; version: string }): Advisory {
  const affected = (vuln.affected ?? []).filter((a) => a.package?.ecosystem === pkg.ecosystem && sameName(pkg.ecosystem, a.package?.name ?? "", pkg.name));
  let fixed: string | null | undefined;
  let range: string | undefined;
  const allFixed: string[] = [];

  for (const a of affected) {
    for (const r of a.ranges ?? []) {
      if (r.type === "GIT") {
        continue;
      }

      for (const e of r.events) {
        if (e.fixed) {
          allFixed.push(e.fixed);
        }
      }

      const fix = osvFix(pkg.version, r.events);

      if (fix !== undefined && range === undefined) {
        fixed = fix;
        range = osvRangeText(r.events);
      }
    }
  }

  if (range === undefined) {
    // Listed by version only: the closest later fix, if any.
    const later = allFixed.filter((f) => compareVersions(f, pkg.version) > 0).sort(compareVersions);

    if (later.length > 0) {
      fixed = later[0]!;
    }
  }

  const cvss = (vuln.severity ?? []).find((s) => s.type === "CVSS_V4") ?? (vuln.severity ?? []).find((s) => s.type === "CVSS_V3");
  const severity = severityOf(vuln.database_specific?.severity) ?? severityOf(affected[0]?.database_specific?.severity) ?? severityOf(affected[0]?.ecosystem_specific?.severity);

  return {
    source: "osv",
    id: vuln.id,
    aliases: vuln.aliases ?? [],
    ...((vuln.summary ?? vuln.details) && { summary: (vuln.summary ?? vuln.details!.split("\n")[0]!).trim() }),
    ...(severity && { severity }),
    ...(cvss && { cvss: { version: cvss.type === "CVSS_V4" ? "4.0" : (/^CVSS:(3\.\d)/.exec(cvss.score)?.[1] ?? "3.x"), vector: cvss.score } }),
    ...(range !== undefined && { affected: range }),
    ...(fixed !== undefined && { fixed }),
    url: `https://osv.dev/vulnerability/${encodeURIComponent(vuln.id)}`,
    references: (vuln.references ?? []).map((r) => r.url).slice(0, 10),
    ...(vuln.database_specific?.cwe_ids?.length && { cwes: vuln.database_specific.cwe_ids }),
    ...(vuln.published && { published: vuln.published }),
    ...(vuln.id.startsWith("MAL-") && { malicious: true }),
  };
}

const OSV = "https://api.osv.dev/v1";

export async function queryOsv(packages: LockedPackage[], options: SourceOptions): Promise<SourceResult> {
  const ctx: HttpContext = { fetch: options.fetch, deadline: Date.now() + options.timeoutMs };

  return withCache(options.cache, "osv", packages, options.offline, async (missing, result) => {
    const idsByPackage = new Map<string, string[]>();

    for (let i = 0; i < missing.length; i += 500) {
      const chunk = missing.slice(i, i + 500);
      const queries = chunk.map((p) => ({ package: { ecosystem: p.ecosystem, name: p.name }, version: p.version }));
      const response = await request(ctx, `${OSV}/querybatch`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ queries }) });

      if (!response.ok) {
        throw await failure(response, "OSV.dev");
      }

      const body = (await response.json()) as { results?: { vulns?: { id: string }[]; next_page_token?: string }[] };

      for (const [j, p] of chunk.entries()) {
        const entry = body.results?.[j] ?? {};
        const ids = (entry.vulns ?? []).map((v) => v.id);
        let token = entry.next_page_token;

        while (token) {
          const more = await request(ctx, `${OSV}/query`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...queries[j], page_token: token }) });

          if (!more.ok) {
            throw await failure(more, "OSV.dev");
          }

          const page = (await more.json()) as { vulns?: { id: string }[]; next_page_token?: string };

          ids.push(...(page.vulns ?? []).map((v) => v.id));
          token = page.next_page_token;
        }

        idsByPackage.set(packageKey(p), ids);
      }
    }

    const details = new Map<string, OsvVuln>();
    let detailError: string | undefined;

    await pool([...new Set([...idsByPackage.values()].flat())], 8, async (id) => {
      if (detailError) {
        return;
      }

      const cached = await options.cache.get<OsvVuln>(`osv-vuln:${id}`);

      if (cached?.fresh) {
        details.set(id, cached.value);

        return;
      }

      try {
        const response = await request(ctx, `${OSV}/vulns/${encodeURIComponent(id)}`);

        if (!response.ok) {
          throw await failure(response, "OSV.dev");
        }

        const vuln = (await response.json()) as OsvVuln;

        details.set(id, vuln);
        await options.cache.set(`osv-vuln:${id}`, vuln);
      } catch (error) {
        if (cached) {
          details.set(id, cached.value);
        } else {
          detailError = (error as Error).message;
        }
      }
    });

    for (const p of missing) {
      const ids = idsByPackage.get(packageKey(p));

      // A package is checked only when every one of its entries could be read.
      if (!ids || ids.some((id) => !details.has(id))) {
        continue;
      }

      const advisories = ids.map((id) => details.get(id)!).filter((v) => !v.withdrawn).map((v) => fromOsv(v, p));

      result.advisories.set(packageKey(p), advisories);
    }

    if (detailError) {
      throw new SourceError(detailError);
    }
  });
}

// ---------------------------------------------------------------------------
// GitHub Advisory Database
// ---------------------------------------------------------------------------

interface GithubAdvisory {
  ghsa_id: string;
  cve_id?: string | null;
  html_url?: string;
  summary?: string;
  severity?: string;
  identifiers?: { type: string; value: string }[];
  references?: (string | { url: string })[];
  published_at?: string;
  withdrawn_at?: string | null;
  type?: string;
  cvss?: { score?: number | null; vector_string?: string | null } | null;
  cvss_severities?: { cvss_v3?: { score?: number | null; vector_string?: string | null } | null; cvss_v4?: { score?: number | null; vector_string?: string | null } | null } | null;
  cwes?: { cwe_id: string }[] | null;
  vulnerabilities?: { package?: { ecosystem?: string; name?: string }; vulnerable_version_range?: string | null; first_patched_version?: string | { identifier?: string } | null }[];
}

const GITHUB_ECOSYSTEM: Record<Ecosystem, string> = { npm: "npm", NuGet: "nuget" };

/** Normalises a GitHub advisory for one package version; null when it does not affect the version. */
export function fromGithub(advisory: GithubAdvisory, pkg: { ecosystem: Ecosystem; name: string; version: string }): Advisory | null {
  if (advisory.withdrawn_at) {
    return null;
  }

  const matching = (advisory.vulnerabilities ?? []).filter(
    (v) => v.package?.ecosystem === GITHUB_ECOSYSTEM[pkg.ecosystem] && sameName(pkg.ecosystem, v.package?.name ?? "", pkg.name) && v.vulnerable_version_range && inGithubRange(pkg.version, v.vulnerable_version_range),
  );
  const v = matching[0];

  if (!v) {
    return null;
  }

  const patched = typeof v.first_patched_version === "string" ? v.first_patched_version : (v.first_patched_version?.identifier ?? null);
  const c4 = advisory.cvss_severities?.cvss_v4;
  const c3 = advisory.cvss_severities?.cvss_v3 ?? advisory.cvss;
  const cvss = c4?.vector_string ? { version: "4.0", ...(c4.score && { score: c4.score }), vector: c4.vector_string } : c3?.vector_string ? { version: /^CVSS:(3\.\d)/.exec(c3.vector_string)?.[1] ?? "3.x", ...(c3.score && { score: c3.score }), vector: c3.vector_string } : undefined;
  const severity = severityOf(advisory.severity);

  return {
    source: "github",
    id: advisory.ghsa_id,
    aliases: [...new Set([...(advisory.cve_id ? [advisory.cve_id] : []), ...(advisory.identifiers ?? []).map((i) => i.value)])].filter((a) => a !== advisory.ghsa_id),
    ...(advisory.summary && { summary: advisory.summary }),
    ...(severity && { severity }),
    ...(cvss && { cvss }),
    affected: v.vulnerable_version_range!,
    fixed: patched,
    url: advisory.html_url ?? `https://github.com/advisories/${advisory.ghsa_id}`,
    references: (advisory.references ?? []).map((r) => (typeof r === "string" ? r : r.url)).slice(0, 10),
    ...(advisory.cwes?.length && { cwes: advisory.cwes.map((c) => c.cwe_id) }),
    ...(advisory.published_at && { published: advisory.published_at }),
    ...(advisory.type === "malware" && { malicious: true }),
  };
}

const GITHUB = "https://api.github.com";
/** Kept well under the URL length GitHub accepts. */
const MAX_AFFECTS_LENGTH = 3000;

/**
 * The next page of a GitHub answer (`Link: <…>; rel="next"`), only when it is on the API's own origin: the request
 * carries the token, which must never be sent to another host, whatever the answer says.
 */
export function nextPage(link: string | null, apiUrl: string): string | null {
  const next = /<([^>]+)>;\s*rel="next"/.exec(link ?? "")?.[1];

  if (!next) {
    return null;
  }

  try {
    return new URL(next).origin === new URL(apiUrl).origin ? next : null;
  } catch {
    return null;
  }
}

export async function queryGithub(packages: LockedPackage[], options: SourceOptions & { token?: string; apiUrl?: string }): Promise<SourceResult> {
  const ctx: HttpContext = { fetch: options.fetch, deadline: Date.now() + options.timeoutMs };
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "qualis",
    ...(options.token && { authorization: `Bearer ${options.token}` }),
  };

  return withCache(options.cache, "github", packages, options.offline, async (missing, result) => {
    for (const ecosystem of ["npm", "NuGet"] as Ecosystem[]) {
      const list = missing.filter((p) => p.ecosystem === ecosystem);
      const chunks: LockedPackage[][] = [];
      let current: LockedPackage[] = [];
      let length = 0;

      for (const p of list) {
        const item = encodeURIComponent(`${p.name}@${p.version}`).length + 3;

        if (current.length > 0 && (length + item > MAX_AFFECTS_LENGTH || current.length >= 500)) {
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

      for (const chunk of chunks) {
        const advisories: GithubAdvisory[] = [];
        let url: string | null =
          `${options.apiUrl ?? GITHUB}/advisories?ecosystem=${GITHUB_ECOSYSTEM[ecosystem]}&per_page=100&affects=` + chunk.map((p) => encodeURIComponent(`${p.name}@${p.version}`)).join(",");

        while (url) {
          let response = await request(ctx, url, { headers });

          if (response.status === 401 && headers["authorization"]) {
            // A token that GitHub rejects (expired, revoked, of another host): go on without it, with the lower limit.
            delete headers["authorization"];
            result.notices.push("the GitHub token (GITHUB_TOKEN, GH_TOKEN or QUALIS_GITHUB_TOKEN) was rejected with HTTP 401; the anonymous API was used instead");
            response = await request(ctx, url, { headers });
          }

          if (!response.ok) {
            if ((response.status === 403 || response.status === 429) && response.headers.get("x-ratelimit-remaining") === "0") {
              const reset = Number(response.headers.get("x-ratelimit-reset"));
              const when = Number.isFinite(reset) && reset > 0 ? ` until ${new Date(reset * 1000).toISOString()}` : "";

              throw new SourceError(`rate limit exceeded${when}${options.token ? "" : "; set GITHUB_TOKEN for a higher limit"}`);
            }

            throw await failure(response, "GitHub");
          }

          advisories.push(...((await response.json()) as GithubAdvisory[]));
          url = nextPage(response.headers.get("link"), options.apiUrl ?? GITHUB);
        }

        for (const p of chunk) {
          result.advisories.set(
            packageKey(p),
            advisories.map((a) => fromGithub(a, p)).filter((a): a is Advisory => a !== null),
          );
        }
      }
    }
  });
}

// ---------------------------------------------------------------------------
// NIST NVD
// ---------------------------------------------------------------------------

interface NvdCvss {
  type?: string;
  cvssData?: { version?: string; baseScore?: number; baseSeverity?: string; vectorString?: string };
  baseSeverity?: string;
}

export function fromNvd(cve: {
  id: string;
  vulnStatus?: string;
  published?: string;
  descriptions?: { lang: string; value: string }[];
  metrics?: Record<string, NvdCvss[] | undefined>;
  weaknesses?: { description?: { value: string }[] }[];
  references?: { url: string }[];
}): NvdRecord {
  let cvss: NvdRecord["cvss"];
  let severity: AdvisorySeverity | undefined;

  for (const key of ["cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"]) {
    const list = cve.metrics?.[key] ?? [];
    const metric = list.find((m) => m.type === "Primary") ?? list[0];

    if (!metric?.cvssData) {
      continue;
    }

    cvss = {
      version: metric.cvssData.version ?? key.replace("cvssMetricV", "").replace(/^(\d)(\d)$/, "$1.$2"),
      ...(metric.cvssData.baseScore !== undefined && { score: metric.cvssData.baseScore }),
      ...(metric.cvssData.vectorString && { vector: metric.cvssData.vectorString }),
    };
    severity = severityOf(metric.cvssData.baseSeverity ?? metric.baseSeverity);
    break;
  }

  const summary = cve.descriptions?.find((d) => d.lang === "en")?.value;

  return {
    id: cve.id,
    status: cve.vulnStatus ?? "unknown",
    ...(summary && { summary }),
    ...(severity && { severity }),
    ...(cvss && { cvss }),
    cwes: [...new Set((cve.weaknesses ?? []).flatMap((w) => (w.description ?? []).map((d) => d.value)).filter((v) => /^CWE-\d+$/.test(v)))],
    ...(cve.published && { published: cve.published }),
    references: (cve.references ?? []).map((r) => r.url).slice(0, 10),
  };
}

const NVD = "https://services.nvd.nist.gov/rest/json/cves/2.0";

/**
 * Reads the NVD records of CVEs. NVD indexes products by CPE, not by package-manager name, so it is
 * asked about the CVEs found by the other sources: it confirms them and adds the CVSS score and CWEs.
 * Its public rate limit is 5 requests in 30 seconds (50 with an API key).
 */
export async function queryNvd(
  cves: string[],
  options: SourceOptions & { apiKey?: string },
): Promise<{ records: Map<string, NvdRecord>; fromCache: number; staleSince?: number; error?: string; missing: string[] }> {
  const ctx: HttpContext = { fetch: options.fetch, deadline: Date.now() + options.timeoutMs };
  const records = new Map<string, NvdRecord>();
  let fromCache = 0;
  let staleSince: number | undefined;
  let error: string | undefined;
  const interval = options.apiKey ? 700 : 6500;
  let last = 0;

  for (const id of cves) {
    const cached = await options.cache.get<NvdRecord>(`nvd:${id}`);

    if (cached?.fresh) {
      records.set(id, cached.value);
      fromCache++;
      continue;
    }

    if (!error && !options.offline) {
      try {
        const wait = last + interval - Date.now();

        if (wait > 0) {
          if (Date.now() + wait >= ctx.deadline) {
            throw new SourceError("time limit reached");
          }

          await sleep(wait);
        }

        last = Date.now();
        const response = await request(ctx, `${NVD}?cveId=${encodeURIComponent(id)}`, { headers: { "user-agent": "qualis", ...(options.apiKey && { apiKey: options.apiKey }) } });

        if (!response.ok) {
          throw await failure(response, "NVD");
        }

        const body = (await response.json()) as { vulnerabilities?: { cve: Parameters<typeof fromNvd>[0] }[] };
        const cve = body.vulnerabilities?.[0]?.cve;
        const record: NvdRecord = cve ? fromNvd(cve) : { id, status: "Not in NVD", cwes: [], references: [] };

        records.set(id, record);
        await options.cache.set(`nvd:${id}`, record);
        continue;
      } catch (e) {
        error = (e as Error).message;
      }
    } else if (options.offline) {
      error = "offline mode";
    }

    if (cached) {
      records.set(id, cached.value);
      fromCache++;
      staleSince = Math.min(staleSince ?? Infinity, cached.fetchedAt);
    }
  }

  return { records, fromCache, ...(staleSince !== undefined && { staleSince }), ...(error && { error }), missing: cves.filter((c) => !records.has(c)) };
}
