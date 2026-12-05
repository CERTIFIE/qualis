// Advisories of a package: grouped by vulnerability and merged into one finding, with its message.
import type { DependencySourceId, DependencyVulnerability, Severity, VulnerabilitySeverity } from "@qualis/schema";
import { compareStrings } from "../paths.js";
import { type LockedPackage } from "./lockfiles.js";
import { type Advisory, type NvdRecord } from "./sources.js";
import { compareVersions } from "./versions.js";
import { ALL_SOURCES } from "./check-model.js";

export const SEVERITY_RANK: Record<VulnerabilitySeverity, number> = { unknown: 0, low: 1, medium: 2, high: 3, critical: 4 };

/** Issue severity of a vulnerability: critical → critical, high → major, medium → minor, low → info; unknown counts as high. */
export const ISSUE_SEVERITY: Record<VulnerabilitySeverity, Severity> = { critical: "critical", high: "major", medium: "minor", low: "info", unknown: "major" };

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

export function message(v: DependencyVulnerability): string {
  const kind = [v.direct === false ? "transitive" : v.direct ? "direct" : "", v.dev ? "dev" : ""].filter(Boolean).join(" ");
  const what = v.malicious ? "is a known malicious package" : `has a known ${v.severity === "unknown" ? "" : `${v.severity}-severity `}vulnerability`;
  const others = v.aliases.filter((a) => a !== v.id);
  const fix =
    v.fixedVersion === null ? " No fixed version is available: replace or remove the package." : v.fixedVersion ? ` Upgrade to ${v.fixedVersion} or later.` : " Check the advisory for a fixed version.";

  return `${v.package} ${v.version}${kind ? ` (${kind} dependency)` : ""} ${what}: ${v.id}${others.length ? ` (${others.join(", ")})` : ""} – ${v.summary.replace(/\s+/g, " ").trim()}.${fix}`;
}
