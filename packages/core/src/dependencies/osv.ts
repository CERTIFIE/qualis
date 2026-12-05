// OSV.dev vulnerability source.
import type { Ecosystem, LockedPackage } from "./lockfiles.js";
import { compareVersions, osvFix, osvRangeText, type OsvEvent } from "./versions.js";
import { SourceError } from "./source-common.js";
import type { Advisory } from "./source-common.js";
import { request, failure, pool } from "./http.js";
import type { HttpContext } from "./http.js";
import { packageKey, sameName, severityOf, withCache } from "./source-common.js";
import type { SourceResult, SourceOptions } from "./source-common.js";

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
