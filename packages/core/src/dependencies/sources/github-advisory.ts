import { Versions } from "../versions.js";
import type { Advisory, Cvss } from "./advisory.js";
import { PackageKeys, type PackageId } from "./package-keys.js";

type GithubCvss = { score?: number | null; vector_string?: string | null } | null;

type GithubVulnerability = {
  package?: { ecosystem?: string; name?: string };
  vulnerable_version_range?: string | null;
  first_patched_version?: string | { identifier?: string } | null;
};

/** An advisory of the GitHub Advisory Database, as its API returns it. */
export type GithubAdvisoryData = {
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
  cvss?: GithubCvss;
  cvss_severities?: { cvss_v3?: GithubCvss; cvss_v4?: GithubCvss } | null;
  cwes?: { cwe_id: string }[] | null;
  vulnerabilities?: GithubVulnerability[];
};

/** A GitHub advisory as an advisory about one package version. */
export class GithubAdvisory {
  /** How the GitHub API names the ecosystems. */
  static readonly ECOSYSTEM = { npm: "npm", NuGet: "nuget", RubyGems: "rubygems" } as const;

  /** The advisory for the package version; null when it is withdrawn or does not affect the version. */
  static of(advisory: GithubAdvisoryData, pkg: PackageId): Advisory | null {
    const v = advisory.withdrawn_at ? undefined : GithubAdvisory.affecting(advisory, pkg);
    const range = v?.vulnerable_version_range;

    if (!v || !range) {
      return null;
    }

    const patched =
      typeof v.first_patched_version === "string"
        ? v.first_patched_version
        : (v.first_patched_version?.identifier ?? null);
    const cvss = GithubAdvisory.cvss(advisory);
    const severity = PackageKeys.severity(advisory.severity);
    const ids = [...(advisory.cve_id ? [advisory.cve_id] : []), ...(advisory.identifiers ?? []).map((i) => i.value)];

    return {
      source: "github",
      id: advisory.ghsa_id,
      aliases: [...new Set(ids)].filter((a) => a !== advisory.ghsa_id),
      ...(advisory.summary && { summary: advisory.summary }),
      ...(severity && { severity }),
      ...(cvss && { cvss }),
      affected: range,
      fixed: patched,
      url: advisory.html_url ?? `https://github.com/advisories/${advisory.ghsa_id}`,
      references: (advisory.references ?? []).map((r) => (typeof r === "string" ? r : r.url)).slice(0, 10),
      ...(advisory.cwes?.length && { cwes: advisory.cwes.map((c) => c.cwe_id) }),
      ...(advisory.published_at && { published: advisory.published_at }),
      ...(advisory.type === "malware" && { malicious: true }),
    };
  }

  /** The first vulnerability of the advisory whose package and range match the package version. */
  private static affecting(advisory: GithubAdvisoryData, pkg: PackageId): GithubVulnerability | undefined {
    return (advisory.vulnerabilities ?? []).find(
      (v) =>
        v.package?.ecosystem === GithubAdvisory.ECOSYSTEM[pkg.ecosystem] &&
        PackageKeys.sameName(pkg.ecosystem, v.package.name ?? "", pkg.name) &&
        v.vulnerable_version_range &&
        Versions.inGithubRange(pkg.version, v.vulnerable_version_range),
    );
  }

  /** The CVSS of an advisory: version 4 when it has one, else version 3. */
  private static cvss(advisory: GithubAdvisoryData): Cvss | undefined {
    const c4 = advisory.cvss_severities?.cvss_v4;
    const c3 = advisory.cvss_severities?.cvss_v3 ?? advisory.cvss;

    if (c4?.vector_string) {
      return { version: "4.0", ...(c4.score && { score: c4.score }), vector: c4.vector_string };
    }

    if (c3?.vector_string) {
      return {
        version: PackageKeys.cvss3Version(c3.vector_string),
        ...(c3.score && { score: c3.score }),
        vector: c3.vector_string,
      };
    }

    return undefined;
  }
}
