// GitHub Advisory Database vulnerability source.
import type { Ecosystem, LockedPackage } from "./lockfiles.js";
import { inGithubRange } from "./versions.js";
import { SourceError } from "./source-common.js";
import type { Advisory } from "./source-common.js";
import { request, failure } from "./http.js";
import type { HttpContext } from "./http.js";
import { packageKey, sameName, severityOf, withCache } from "./source-common.js";
import type { SourceResult, SourceOptions } from "./source-common.js";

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
