import type { OsvEvent } from "../versions.js";
import { Versions } from "../versions.js";
import type { Advisory } from "./advisory.js";
import { PackageKeys, type PackageId } from "./package-keys.js";

type OsvAffected = {
  package?: { ecosystem?: string; name?: string };
  ranges?: { type: string; events: OsvEvent[] }[];
  versions?: string[];
  database_specific?: { severity?: string };
  ecosystem_specific?: { severity?: string };
};

/** An entry of OSV.dev, as its API returns it. */
export type OsvVuln = {
  id: string;
  modified?: string;
  published?: string;
  withdrawn?: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: { type: string; score: string }[];
  affected?: OsvAffected[];
  references?: { type?: string; url: string }[];
  database_specific?: { severity?: string; cwe_ids?: string[] };
};

/** An OSV entry as an advisory about one package version. */
export class OsvAdvisory {
  static of(vuln: OsvVuln, pkg: PackageId): Advisory {
    const affected = (vuln.affected ?? []).filter(
      (a) =>
        a.package?.ecosystem === pkg.ecosystem && PackageKeys.sameName(pkg.ecosystem, a.package.name ?? "", pkg.name),
    );
    const { range, fixed } = OsvAdvisory.fix(affected, pkg.version);
    const severity =
      PackageKeys.severity(vuln.database_specific?.severity) ??
      PackageKeys.severity(affected[0]?.database_specific?.severity) ??
      PackageKeys.severity(affected[0]?.ecosystem_specific?.severity);
    const summary = vuln.summary ?? vuln.details?.split("\n")[0];
    const cvss = OsvAdvisory.cvss(vuln);

    return {
      source: "osv",
      id: vuln.id,
      aliases: vuln.aliases ?? [],
      ...(summary && { summary: summary.trim() }),
      ...(severity && { severity }),
      ...(cvss && { cvss }),
      ...(range !== undefined && { affected: range }),
      ...(fixed !== undefined && { fixed }),
      url: `https://osv.dev/vulnerability/${encodeURIComponent(vuln.id)}`,
      references: (vuln.references ?? []).map((r) => r.url).slice(0, 10),
      ...(vuln.database_specific?.cwe_ids?.length && { cwes: vuln.database_specific.cwe_ids }),
      ...(vuln.published && { published: vuln.published }),
      ...(vuln.id.startsWith("MAL-") && { malicious: true }),
    };
  }

  /**
   * The first range (not of git commits) that affects the version, and its fix. An entry listed by versions only
   * has no such range: its fix is the closest later one of any range.
   */
  private static fix(affected: OsvAffected[], version: string): { range?: string; fixed?: string | null } {
    const ranges = affected.flatMap((a) => a.ranges ?? []).filter((r) => r.type !== "GIT");

    for (const r of ranges) {
      const fixed = Versions.osvFix(version, r.events);

      if (fixed !== undefined) {
        return { range: Versions.osvRangeText(r.events), fixed };
      }
    }

    const later = ranges
      .flatMap((r) => r.events.flatMap((e) => (e.fixed ? [e.fixed] : [])))
      .filter((f) => Versions.compare(f, version) > 0)
      .sort((a, b) => Versions.compare(a, b));

    return later[0] === undefined ? {} : { fixed: later[0] };
  }

  /** The CVSS of an entry: version 4 when it has one, else version 3. */
  private static cvss(vuln: OsvVuln): Advisory["cvss"] {
    const scores = vuln.severity ?? [];
    const cvss = scores.find((s) => s.type === "CVSS_V4") ?? scores.find((s) => s.type === "CVSS_V3");

    if (!cvss) {
      return undefined;
    }

    return { version: cvss.type === "CVSS_V4" ? "4.0" : PackageKeys.cvss3Version(cvss.score), vector: cvss.score };
  }
}
