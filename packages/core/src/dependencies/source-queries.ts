// Queries the vulnerability sources for the packages of a project and records the status of each source.
import type { DependencySourceId, DependencySourceStatus } from "@qualis/schema";
import { compareStrings } from "../paths.js";
import { ALL_SOURCES, type DependencyNote, type DependencyOptions } from "./check-model.js";
import type { LockedPackage } from "./lockfiles.js";
import { AdvisoryCache, queryGithub, queryNvd, queryOsv, SOURCE_NAMES, type Advisory, type FetchLike, type NvdRecord, type SourceResult } from "./sources.js";

export interface SourceContext {
  common: { fetch: FetchLike; cache: AdvisoryCache; offline: boolean; timeoutMs: number };
  cache: AdvisoryCache;
  enabled: Set<DependencySourceId>;
  githubToken: string | undefined;
  nvdKey: string | undefined;
  offline: boolean;
}

/** Advisories of one package version, grouped by vulnerability. */
export interface PackageAdvisories {
  pkg: LockedPackage;
  key: string;
  groups: Advisory[][];
}

export function sourceContext(options: DependencyOptions, env: Record<string, string | undefined>, fetchImpl: FetchLike): SourceContext {
  const cache = new AdvisoryCache(options.cacheDir, options.cacheHours * 3_600_000);

  return {
    common: { fetch: fetchImpl, cache, offline: options.offline, timeoutMs: options.timeoutSeconds * 1000 },
    cache,
    enabled: new Set(options.sources),
    githubToken: env["QUALIS_GITHUB_TOKEN"] || env["GITHUB_TOKEN"] || env["GH_TOKEN"] || undefined,
    nvdKey: env["NVD_API_KEY"] || undefined,
    offline: options.offline,
  };
}

type SourceAnswer = { fromCache: number; staleSince?: number; error?: string };

function sourceStatus(id: DependencySourceId, total: number, r: SourceAnswer, checked: number, extra: Partial<DependencySourceStatus> = {}): DependencySourceStatus {
  const s: DependencySourceStatus = {
    id,
    name: SOURCE_NAMES[id],
    status: checked === total ? "ok" : checked === 0 ? "failed" : "partial",
    checked,
    total,
    fromCache: r.fromCache,
    ...(r.staleSince !== undefined && { staleSince: new Date(r.staleSince).toISOString() }),
    ...extra,
  };

  if (r.error) {
    s.message = r.error;
  }

  return s;
}

/** Asks OSV.dev and the GitHub Advisory Database about every package, in parallel. */
export async function queryPackageSources(packages: LockedPackage[], ctx: SourceContext, sources: DependencySourceStatus[], notes: DependencyNote[]) {
  const [osv, github] = await Promise.all(
    (["osv", "github"] as const).map(async (id): Promise<SourceResult | null> => {
      if (!ctx.enabled.has(id) || packages.length === 0) {
        return null;
      }

      return id === "osv" ? queryOsv(packages, ctx.common) : queryGithub(packages, { ...ctx.common, ...(ctx.githubToken && { token: ctx.githubToken }) });
    }),
  );

  for (const r of [osv, github]) {
    for (const n of r?.notices ?? []) {
      notes.push({ level: "warning", message: n });
    }
  }

  if (osv) {
    sources.push(sourceStatus("osv", packages.length, osv, osv.advisories.size));
  }

  if (github) {
    sources.push(sourceStatus("github", packages.length, github, github.advisories.size, { authenticated: Boolean(ctx.githubToken) && !github.notices.some((n) => n.includes("token")) }));
  }

  return { osv: osv ?? null, github: github ?? null };
}

/** NVD: confirms the CVEs and adds the CVSS score. */
export async function confirmCves(perPackage: PackageAdvisories[], ctx: SourceContext, sources: DependencySourceStatus[]): Promise<Map<string, NvdRecord>> {
  if (!ctx.enabled.has("nvd")) {
    return new Map();
  }

  const cves = [...new Set(perPackage.flatMap((p) => p.groups.flatMap((g) => g.flatMap((a) => [a.id, ...a.aliases]).filter((i) => i.startsWith("CVE-")))))].sort(compareStrings);

  if (cves.length === 0) {
    sources.push({ id: "nvd", name: SOURCE_NAMES.nvd, status: "ok", checked: 0, total: 0, fromCache: 0, authenticated: Boolean(ctx.nvdKey), message: "no CVE to confirm" });

    return new Map();
  }

  const result = await queryNvd(cves, { ...ctx.common, ...(ctx.nvdKey && { apiKey: ctx.nvdKey }) });
  const s = sourceStatus("nvd", cves.length, result, result.records.size, { authenticated: Boolean(ctx.nvdKey) });

  if (result.missing.length > 0) {
    s.message = `${s.message ?? "not checked"}; CVEs not confirmed: ${result.missing.slice(0, 10).join(", ")}${result.missing.length > 10 ? ", …" : ""}${ctx.nvdKey || ctx.offline ? "" : " (set NVD_API_KEY for a 10× higher rate limit)"}`;
  }

  sources.push(s);

  return result.records;
}

/** Adds the disabled sources and the ones with nothing to check, in the order of ALL_SOURCES. */
export function completeSources(sources: DependencySourceStatus[], enabled: Set<DependencySourceId>, packageCount: number): void {
  for (const id of ALL_SOURCES) {
    if (enabled.has(id) || sources.some((s) => s.id === id)) {
      continue;
    }

    sources.push({ id, name: SOURCE_NAMES[id], status: "disabled", checked: 0, total: 0, fromCache: 0, message: "disabled in dependencies.sources" });
  }

  if (packageCount === 0) {
    for (const id of ["osv", "github"] as const) {
      if (enabled.has(id)) {
        sources.push({ id, name: SOURCE_NAMES[id], status: "ok", checked: 0, total: 0, fromCache: 0, message: "no package to check" });
      }
    }
  }

  sources.sort((a, b) => ALL_SOURCES.indexOf(a.id) - ALL_SOURCES.indexOf(b.id));
}

/** Every source that did not answer for everything is a warning. */
export function sourceNotes(sources: DependencySourceStatus[], notes: DependencyNote[]): void {
  for (const s of sources) {
    if (s.status === "disabled") {
      notes.push({ level: "info", message: `${s.name} was not consulted: disabled in dependencies.sources` });
      continue;
    }

    const what = s.id === "nvd" ? "CVEs" : "packages";

    if (s.status !== "ok") {
      notes.push({
        level: "warning",
        message: `${s.name}: ${s.status === "failed" ? `no ${what} checked` : `only ${s.checked} of ${s.total} ${what} checked`}${s.message ? ` (${s.message})` : ""}. Vulnerabilities this source knows about may be missing from the report.`,
      });
    }

    if (s.staleSince) {
      notes.push({ level: "warning", message: `${s.name}: could not be reached, cached answers from ${s.staleSince.slice(0, 10)} were used for some ${what}${s.message ? ` (${s.message})` : ""}` });
    }
  }
}
