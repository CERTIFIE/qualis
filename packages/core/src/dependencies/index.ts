import os from "node:os";
import path from "node:path";
import picomatch from "picomatch";
import type {
  DependencyReport,
  DependencySourceId,
  DependencySourceStatus,
  DependencyVulnerability,
  Severity,
  VulnerabilitySeverity,
} from "@qualis/schema";
import { compareStrings } from "../paths.js";
import { scanManifests, type LockedPackage } from "./lockfiles.js";
import {
  AdvisoryCache,
  packageKey,
  queryGithub,
  queryNvd,
  queryOsv,
  SOURCE_NAMES,
  type Advisory,
  type FetchLike,
  type NvdRecord,
  type SourceResult,
} from "./sources.js";
import { compareVersions } from "./versions.js";

export { compareVersions, inGithubRange, osvFix } from "./versions.js";
export { DEFAULT_SKIPPED_MANIFEST_PATHS, parseNpmLock, parsePnpmLock, parseYarnLock, parseNugetLock, parseProjectFile, parseProjectAssets, parsePackagesConfig, scanManifests } from "./lockfiles.js";
export type { FetchLike } from "./sources.js";

export const DEPENDENCY_RULE_ID = "dependencies:vulnerable-dependency";
export const ALL_SOURCES: DependencySourceId[] = ["osv", "github", "nvd"];

export interface DependencyOptions {
  enabled: boolean;
  sources: DependencySourceId[];
  offline: boolean;
  cacheDir: string | null;
  cacheHours: number;
  timeoutSeconds: number;
  exclude: string[];
  ignore: { id: string; reason: string; package?: string; until?: string }[];
  /**
   * Packages served by a private registry (a `resolved` URL of the lockfile, or the registry of `.npmrc` /
   * `.yarnrc.yml` for their scope): `skip` (default) never sends their names to the advisory databases.
   */
  privatePackages: "skip" | "check";
  /** Folders whose manifests are not checked (globs): test fixtures, examples, docs by default. */
  skipPaths: string[];
}

/** Default cache folder: `$XDG_CACHE_HOME`, `%LOCALAPPDATA%` or `~/.cache`, then `qualis/advisories`. */
export function defaultCacheDir(): string {
  const base = process.env["XDG_CACHE_HOME"] || (process.platform === "win32" && process.env["LOCALAPPDATA"]) || path.join(os.homedir(), ".cache");

  return path.join(base, "qualis", "advisories");
}

export interface DependencyNote {
  level: "error" | "warning" | "info";
  message: string;
  path?: string;
}

/** An issue to raise on a manifest line. */
export interface DependencyIssue {
  path: string;
  line: number;
  severity: Severity;
  message: string;
  /** Stable identity: rule, manifest, package, version and vulnerability. */
  key: string;
  vulnerability: DependencyVulnerability;
}

export interface DependencyCheck {
  report: DependencyReport;
  issues: DependencyIssue[];
  notes: DependencyNote[];
  /** Package versions that no source checked: their vulnerabilities are unknown. */
  unchecked: number;
  /** Why they were not checked, in words (empty when all were). */
  uncheckedReason: string;
}

const SEVERITY_RANK: Record<VulnerabilitySeverity, number> = { unknown: 0, low: 1, medium: 2, high: 3, critical: 4 };
/** Issue severity of a vulnerability: critical → critical, high → major, medium → minor, low → info; unknown counts as high. */
const ISSUE_SEVERITY: Record<VulnerabilitySeverity, Severity> = { critical: "critical", high: "major", medium: "minor", low: "info", unknown: "major" };

/** The preferred id of a vulnerability: CVE, then GHSA, then the first id. */
function preferredId(ids: string[]): string {
  return ids.find((i) => i.startsWith("CVE-")) ?? ids.find((i) => i.startsWith("GHSA-")) ?? ids[0]!;
}

/** Groups the advisories of one package that describe the same vulnerability (sharing an id or alias). */
export function groupAdvisories(advisories: Advisory[]): Advisory[][] {
  const parent = advisories.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const owner = new Map<string, number>();

  for (const [i, a] of advisories.entries()) {
    for (const id of [a.id, ...a.aliases]) {
      const j = owner.get(id);

      if (j === undefined) {
        owner.set(id, i);
      } else {
        parent[find(i)] = find(j);
      }
    }
  }

  const groups = new Map<number, Advisory[]>();

  for (const [i, a] of advisories.entries()) {
    groups.set(find(i), [...(groups.get(find(i)) ?? []), a]);
  }

  return [...groups.values()];
}

/** Merges the advisories of one vulnerability of one package into one entry. */
export function mergeAdvisories(group: Advisory[], pkg: LockedPackage, nvd: Map<string, NvdRecord>): Omit<DependencyVulnerability, "locations"> {
  const ids = [...new Set(group.flatMap((a) => [a.id, ...a.aliases]))].filter((i) => ADVISORY_ID.test(i)).sort(compareStrings);

  if (ids.length === 0) {
    ids.push("unknown-advisory");
  }

  const id = preferredId(ids);
  const github = group.find((a) => a.source === "github");
  const osv = group.find((a) => a.source === "osv");
  const record = ids.filter((i) => i.startsWith("CVE-")).map((i) => nvd.get(i)).find((r) => r !== undefined);
  const confirmed = record && record.status !== "Not in NVD";
  const sources = [...new Set(group.map((a) => a.source))];

  if (confirmed) {
    sources.push("nvd");
  }

  let severity: VulnerabilitySeverity = "unknown";

  for (const s of [...group.map((a) => a.severity), record?.severity]) {
    if (s && SEVERITY_RANK[s] > SEVERITY_RANK[severity]) {
      severity = s;
    }
  }

  const cvssOf = (source: DependencySourceId, c: Advisory["cvss"]) => (c ? { ...c, source } : undefined);
  const cvss =
    (record?.cvss?.score !== undefined ? cvssOf("nvd", record.cvss) : undefined) ??
    (github?.cvss?.score !== undefined ? cvssOf("github", github.cvss) : undefined) ??
    cvssOf("github", github?.cvss) ??
    cvssOf("osv", osv?.cvss) ??
    cvssOf("nvd", record?.cvss);

  // The fixed version: the highest one any source names (a lower one may not fix every source's finding).
  const fixes = group.map((a) => a.fixed).filter((f): f is string => typeof f === "string" && compareVersions(f, pkg.version) > 0);
  const fixedVersion = fixes.length > 0 ? fixes.sort(compareVersions).at(-1)! : group.some((a) => a.fixed === null) ? null : undefined;

  const references = [
    ...group.map((a) => a.url).filter((u): u is string => Boolean(u)),
    ...(confirmed ? [`https://nvd.nist.gov/vuln/detail/${record.id}`] : []),
    ...group.flatMap((a) => a.references),
    ...(record?.references ?? []),
  ];
  const cwes = [...new Set([...group.flatMap((a) => a.cwes ?? []), ...(record?.cwes ?? [])])].filter((c) => /^CWE-\d+$/.test(c)).sort(compareStrings);
  const published = [...group.map((a) => a.published), record?.published].filter((p): p is string => Boolean(p)).sort()[0];

  return {
    id,
    aliases: ids,
    ecosystem: pkg.ecosystem,
    package: pkg.name,
    version: pkg.version,
    ...(pkg.direct !== undefined && { direct: pkg.direct }),
    ...(pkg.dev !== undefined && { dev: pkg.dev }),
    severity,
    ...(cvss && { cvss }),
    summary: plainText(github?.summary ?? osv?.summary ?? record?.summary ?? group[0]!.summary ?? id),
    ...((github?.affected ?? osv?.affected) && { affectedVersions: plainText((github?.affected ?? osv?.affected)!) }),
    ...(fixedVersion !== undefined && { fixedVersion: fixedVersion === null ? null : plainText(fixedVersion) }),
    sources: ALL_SOURCES.filter((s) => sources.includes(s)),
    ...(record && { nvdStatus: record.status }),
    ...(cwes.length > 0 && { cwes }),
    ...(published && { published }),
    ...(group.some((a) => a.malicious) && { malicious: true }),
    // Only web links: a reference is shown as a link (UI, SARIF), so javascript: and the like are dropped.
    references: [...new Set(references)].filter((u) => /^https:\/\/[^\s]+$/.test(u) && !/[\u0000-\u001f\u007f-\u009f]/.test(u)).slice(0, 12),
  };
}

/**
 * Text that comes from the advisory databases, as plain text: control characters (terminal escapes, CR) and
 * bidirectional overrides are removed, so that a forged or compromised answer cannot rewrite what the terminal shows.
 */
export function plainText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

/** Ids of advisories as the databases write them (CVE-…, GHSA-…, OSV ids); anything else is dropped. */
const ADVISORY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

function message(v: DependencyVulnerability): string {
  const kind = [v.direct === false ? "transitive" : v.direct ? "direct" : "", v.dev ? "dev" : ""].filter(Boolean).join(" ");
  const what = v.malicious ? "is a known malicious package" : `has a known ${v.severity === "unknown" ? "" : `${v.severity}-severity `}vulnerability`;
  const others = v.aliases.filter((a) => a !== v.id);
  const fix =
    v.fixedVersion === null ? " No fixed version is available: replace or remove the package." : v.fixedVersion ? ` Upgrade to ${v.fixedVersion} or later.` : " Check the advisory for a fixed version.";

  return `${v.package} ${v.version}${kind ? ` (${kind} dependency)` : ""} ${what}: ${v.id}${others.length ? ` (${others.join(", ")})` : ""} – ${v.summary.replace(/\s+/g, " ").trim()}.${fix}`;
}

export interface CheckDependenciesOptions {
  baseDir: string;
  /** Glob patterns of files to skip (the configuration's `exclude`). */
  exclude: string[];
  options: DependencyOptions;
  fetch?: FetchLike;
  env?: Record<string, string | undefined>;
  now?: Date;
}

/** Reads the dependency manifests of a project and checks every package version against the advisory databases. */
export async function checkDependencies(input: CheckDependenciesOptions): Promise<DependencyCheck> {
  const { options } = input;
  const env = input.env ?? process.env;
  const fetchImpl = input.fetch ?? (globalThis.fetch as unknown as FetchLike);
  const notes: DependencyNote[] = [];
  const scan = await scanManifests(input.baseDir, input.exclude, options.skipPaths);

  notes.push(...scan.notes);

  // Distinct package versions; the manifests where each appears.
  const isExcluded = options.exclude.length > 0 ? picomatch(options.exclude, { nocase: true }) : () => false;
  const byKey = new Map<string, { pkg: LockedPackage; locations: { path: string; line: number }[] }>();
  const excluded = new Set<string>();
  const privatePackages = new Map<string, Set<string>>();

  for (const m of scan.manifests) {
    for (const p of m.packages) {
      if (isExcluded(p.name)) {
        excluded.add(p.name);
        continue;
      }

      if (p.registry && options.privatePackages !== "check") {
        privatePackages.set(p.registry, (privatePackages.get(p.registry) ?? new Set()).add(p.name));
        continue;
      }

      const key = packageKey(p);
      const entry = byKey.get(key);

      if (!entry) {
        byKey.set(key, { pkg: { ...p }, locations: [{ path: p.manifest, line: p.line }] });
      } else {
        entry.locations.push({ path: p.manifest, line: p.line });

        if (p.direct) {
          entry.pkg.direct = true;
        }

        if (p.dev === false) {
          entry.pkg.dev = false;
        }
      }
    }
  }

  if (excluded.size > 0) {
    notes.push({ level: "info", message: `${excluded.size} package(s) excluded by dependencies.exclude were not checked: ${[...excluded].sort(compareStrings).slice(0, 10).join(", ")}${excluded.size > 10 ? ", …" : ""}` });
  }

  for (const [host, names] of privatePackages) {
    const list = [...names].sort(compareStrings);

    notes.push({
      level: "info",
      message:
        `${list.length} package(s) from the private registry ${host} were not sent to the advisory databases and are not checked: ` +
        `${list.slice(0, 10).join(", ")}${list.length > 10 ? ", …" : ""}. Set dependencies.privatePackages to "check" to check them anyway`,
    });
  }

  const packages = [...byKey.values()].map((e) => e.pkg);

  const cache = new AdvisoryCache(options.cacheDir, options.cacheHours * 3_600_000);
  const timeoutMs = options.timeoutSeconds * 1000;
  const common = { fetch: fetchImpl, cache, offline: options.offline, timeoutMs };
  const githubToken = env["QUALIS_GITHUB_TOKEN"] || env["GITHUB_TOKEN"] || env["GH_TOKEN"] || undefined;
  const nvdKey = env["NVD_API_KEY"] || undefined;
  const enabled = new Set(options.sources);
  const sources: DependencySourceStatus[] = [];

  const status = (id: DependencySourceId, total: number, r: { fromCache: number; staleSince?: number; error?: string }, checked: number, extra: Partial<DependencySourceStatus> = {}): DependencySourceStatus => {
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
  };

  const [osv, github] = await Promise.all(
    (["osv", "github"] as const).map(async (id): Promise<SourceResult | null> => {
      if (!enabled.has(id) || packages.length === 0) {
        return null;
      }

      return id === "osv" ? queryOsv(packages, common) : queryGithub(packages, { ...common, ...(githubToken && { token: githubToken }) });
    }),
  );

  for (const r of [osv, github]) {
    for (const n of r?.notices ?? []) {
      notes.push({ level: "warning", message: n });
    }
  }

  if (osv) {
    sources.push(status("osv", packages.length, osv, osv.advisories.size));
  }

  if (github) {
    sources.push(status("github", packages.length, github, github.advisories.size, { authenticated: Boolean(githubToken) && !github.notices.some((n) => n.includes("token")) }));
  }

  // Group the advisories of each package by vulnerability.
  const perPackage = packages.map((pkg) => {
    const key = packageKey(pkg);
    const advisories = [...(osv?.advisories.get(key) ?? []), ...(github?.advisories.get(key) ?? [])];

    return { pkg, key, groups: groupAdvisories(advisories) };
  });

  // NVD: confirms the CVEs and adds the CVSS score.
  let nvd = new Map<string, NvdRecord>();

  if (enabled.has("nvd")) {
    const cves = [...new Set(perPackage.flatMap((p) => p.groups.flatMap((g) => g.flatMap((a) => [a.id, ...a.aliases]).filter((i) => i.startsWith("CVE-")))))].sort(compareStrings);

    if (cves.length > 0) {
      const result = await queryNvd(cves, { ...common, ...(nvdKey && { apiKey: nvdKey }) });

      nvd = result.records;
      const s = status("nvd", cves.length, result, result.records.size, { authenticated: Boolean(nvdKey) });

      if (result.missing.length > 0) {
        s.message = `${s.message ?? "not checked"}; CVEs not confirmed: ${result.missing.slice(0, 10).join(", ")}${result.missing.length > 10 ? ", …" : ""}${nvdKey || options.offline ? "" : " (set NVD_API_KEY for a 10× higher rate limit)"}`;
      }

      sources.push(s);
    } else {
      sources.push({ id: "nvd", name: SOURCE_NAMES.nvd, status: "ok", checked: 0, total: 0, fromCache: 0, authenticated: Boolean(nvdKey), message: "no CVE to confirm" });
    }
  }

  for (const id of ALL_SOURCES) {
    if (enabled.has(id) || sources.some((s) => s.id === id)) {
      continue;
    }

    sources.push({ id, name: SOURCE_NAMES[id], status: "disabled", checked: 0, total: 0, fromCache: 0, message: "disabled in dependencies.sources" });
  }

  if (packages.length === 0) {
    for (const id of ["osv", "github"] as const) {
      if (enabled.has(id)) {
        sources.push({ id, name: SOURCE_NAMES[id], status: "ok", checked: 0, total: 0, fromCache: 0, message: "no package to check" });
      }
    }
  }

  sources.sort((a, b) => ALL_SOURCES.indexOf(a.id) - ALL_SOURCES.indexOf(b.id));

  // Every source that did not answer for everything is a warning.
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

  const unchecked = perPackage.filter((p) => !osv?.advisories.has(p.key) && !github?.advisories.has(p.key));
  // With OSV and GitHub both disabled nothing is searched: the person chose it, and the note above says so.
  const searched = Boolean(osv || github);

  if (unchecked.length > 0 && searched) {
    notes.push({
      level: "warning",
      message: `${unchecked.length} package version(s) were not checked by any source: ${unchecked.slice(0, 10).map((p) => `${p.pkg.name}@${p.pkg.version}`).join(", ")}${unchecked.length > 10 ? ", …" : ""}`,
    });
  }

  if (cache.writeError) {
    notes.push({ level: "warning", message: `The advisory cache ${options.cacheDir} cannot be written: ${cache.writeError}` });
  }

  // Vulnerabilities and issues.
  const now = input.now ?? new Date();
  const vulnerabilities: DependencyVulnerability[] = [];
  const issues: DependencyIssue[] = [];
  const usedIgnores = new Set<number>();

  for (const { pkg, key, groups } of perPackage) {
    const locations = byKey.get(key)!.locations;

    for (const group of groups) {
      const v: DependencyVulnerability = { ...mergeAdvisories(group, pkg, nvd), locations };
      const ruleIndex = options.ignore.findIndex((r) => v.aliases.includes(r.id) && (!r.package || r.package.toLowerCase() === v.package.toLowerCase()));
      const rule = options.ignore[ruleIndex];

      if (rule) {
        usedIgnores.add(ruleIndex);

        if (rule.until && new Date(rule.until) < now) {
          notes.push({ level: "warning", message: `dependencies.ignore of ${rule.id} expired on ${rule.until}: ${v.package} ${v.version} is reported again` });
        } else {
          v.ignored = { reason: rule.reason, ...(rule.until && { until: rule.until }) };
          notes.push({ level: "info", message: `${v.id} on ${v.package} ${v.version} is accepted (dependencies.ignore): ${rule.reason}` });
        }
      }

      vulnerabilities.push(v);

      if (v.ignored) {
        continue;
      }

      for (const loc of locations) {
        issues.push({
          path: loc.path,
          line: loc.line,
          severity: v.malicious ? "blocker" : ISSUE_SEVERITY[v.severity],
          message: message(v),
          key: `${loc.path}\0${v.ecosystem}:${v.package}@${v.version}\0${v.id}`,
          vulnerability: v,
        });
      }
    }
  }

  for (const [i, r] of options.ignore.entries()) {
    if (!usedIgnores.has(i)) {
      notes.push({ level: "info", message: `dependencies.ignore of ${r.id} matches no vulnerability found: it can be removed` });
    }
  }

  vulnerabilities.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || compareStrings(a.package, b.package) || compareVersions(a.version, b.version) || compareStrings(a.id, b.id));

  return {
    report: {
      manifests: scan.manifests.map((m) => ({ path: m.path, ecosystem: m.ecosystem, kind: m.kind, packages: m.packages.length })),
      packages: packages.length,
      sources,
      vulnerabilities,
    },
    issues,
    notes,
    unchecked: searched ? unchecked.length : 0,
    uncheckedReason: !searched
      ? ""
      : options.offline
        ? "offline mode, not in the advisory cache"
        : [osv, github].flatMap((r) => (r?.error ? [r.error] : [])).join("; ") || "no source answered for them",
  };
}
