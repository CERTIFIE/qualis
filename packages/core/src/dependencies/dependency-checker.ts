import os from "node:os";
import path from "node:path";
import type { DependencySourceId } from "@qualis/schema";
import { Strings } from "../strings.js";
import { AdvisoryGroups } from "./advisory-groups.js";
import type { CheckDependenciesOptions } from "./check-dependencies-options.js";
import type { DependencyCheck } from "./dependency-check.js";
import type { DependencyNote } from "./dependency-note.js";
import type { LockedPackage } from "./locked-package.js";
import { ManifestScanner } from "./manifests/index.js";
import { PackageSet } from "./package-set.js";
import { ShortList } from "./short-list.js";
import { SourceStatuses } from "./source-statuses.js";
import {
  AdvisoryCache,
  GithubSource,
  NvdSource,
  OsvSource,
  PackageKeys,
  SystemClock,
  type Advisory,
  type NvdRecord,
  type SourceOptions,
  type SourceResult,
} from "./sources/index.js";
import { VulnerabilityFindings } from "./vulnerability-findings.js";
import { VulnerabilityMerge } from "./vulnerability-merge.js";

/** A package version and its advisories, grouped by vulnerability. */
type PackageAdvisories = { pkg: LockedPackage; key: string; groups: Advisory[][] };

/** Reads the dependency manifests of a project and checks every package version against the advisory databases. */
export class DependencyChecker {
  /** The rule under which vulnerable dependencies are reported. */
  static readonly RULE_ID = "dependencies:vulnerable-dependency";
  static readonly ALL_SOURCES: DependencySourceId[] = SourceStatuses.ALL;

  private readonly notes: DependencyNote[] = [];
  private readonly statuses = new SourceStatuses();
  private readonly enabled: Set<DependencySourceId>;
  private readonly cache: AdvisoryCache;
  private readonly common: SourceOptions;
  private readonly githubToken: string | undefined;
  private readonly nvdKey: string | undefined;

  private constructor(private readonly input: CheckDependenciesOptions) {
    const { options } = input;
    const env = input.env ?? process.env;
    const clock = input.clock ?? new SystemClock();

    this.enabled = new Set(options.sources);
    this.cache = new AdvisoryCache(options.cacheDir, options.cacheHours * 3_600_000, clock);

    this.common = {
      fetch: input.fetch ?? globalThis.fetch,
      clock,
      cache: this.cache,
      offline: options.offline,
      timeoutMs: options.timeoutSeconds * 1000,
    };

    this.githubToken = env["QUALIS_GITHUB_TOKEN"] || env["GITHUB_TOKEN"] || env["GH_TOKEN"] || undefined;
    this.nvdKey = env["NVD_API_KEY"] || undefined;
  }

  /** Default cache folder: `$XDG_CACHE_HOME`, `%LOCALAPPDATA%` or `~/.cache`, then `qualis/advisories`. */
  static defaultCacheDir(): string {
    const base =
      process.env["XDG_CACHE_HOME"] ||
      (process.platform === "win32" && process.env["LOCALAPPDATA"]) ||
      path.join(os.homedir(), ".cache");

    return path.join(base, "qualis", "advisories");
  }

  static async check(input: CheckDependenciesOptions): Promise<DependencyCheck> {
    const checker = new DependencyChecker(input);
    const scan = await ManifestScanner.scan(input.baseDir, input.exclude, input.options.skipPaths);
    const set = PackageSet.of(scan.manifests, input.options);
    const packages = set.packages;

    checker.notes.push(...scan.notes, ...set.notes());

    const { osv, github } = await checker.search(packages);
    const perPackage = packages.map((pkg): PackageAdvisories => {
      const key = PackageKeys.key(pkg);

      return {
        pkg,
        key,
        groups: AdvisoryGroups.group([...(osv?.advisories.get(key) ?? []), ...(github?.advisories.get(key) ?? [])]),
      };
    });
    const nvd = await checker.confirm(perPackage);

    checker.statuses.complete(checker.enabled);
    checker.notes.push(...checker.statuses.notes());

    const unchecked = perPackage.filter((p) => !osv?.advisories.has(p.key) && !github?.advisories.has(p.key));
    // With OSV and GitHub both disabled nothing is searched: the person chose it, and the note about it says so.
    const searched = Boolean(osv || github);

    checker.noteUnchecked(searched ? unchecked : []);

    const findings = new VulnerabilityFindings(input.options.ignore, input.now ?? new Date());

    for (const { pkg, key, groups } of perPackage) {
      for (const group of groups) {
        findings.add({ ...VulnerabilityMerge.merge(group, pkg, nvd), locations: set.locations(key) });
      }
    }

    findings.finish();
    checker.notes.push(...findings.notes);

    return {
      report: {
        manifests: scan.manifests.map((m) => ({
          path: m.path,
          ecosystem: m.ecosystem,
          kind: m.kind,
          packages: m.packages.length,
        })),
        packages: packages.length,
        privatePackages: set.privateCount,
        excludedPackages: set.excludedCount,
        sources: checker.statuses.list,
        vulnerabilities: findings.vulnerabilities,
      },
      issues: findings.issues,
      notes: checker.notes,
      unchecked: searched ? unchecked.length : 0,
      uncheckedReason: searched ? checker.uncheckedReason([osv, github]) : "",
    };
  }

  /** Asks OSV and GitHub about the packages, at the same time. */
  private async search(packages: LockedPackage[]): Promise<{ osv: SourceResult | null; github: SourceResult | null }> {
    const ask = (id: "osv" | "github", query: () => Promise<SourceResult>) =>
      this.enabled.has(id) && packages.length > 0 ? query() : Promise.resolve(null);
    const [osv, github] = await Promise.all([
      ask("osv", () => OsvSource.query(packages, this.common)),
      ask("github", () =>
        GithubSource.query(packages, { ...this.common, ...(this.githubToken && { token: this.githubToken }) }),
      ),
    ]);

    for (const n of [...(osv?.notices ?? []), ...(github?.notices ?? [])]) {
      this.notes.push({ level: "warning", message: n });
    }

    if (osv) {
      this.statuses.add("osv", packages.length, osv, osv.advisories.size);
    }

    if (github) {
      this.statuses.add("github", packages.length, github, github.advisories.size, {
        authenticated: Boolean(this.githubToken) && !github.notices.some((n) => n.includes("token")),
      });
    }

    if (packages.length === 0) {
      for (const id of ["osv", "github"] as const) {
        if (this.enabled.has(id)) {
          this.statuses.addIdle(id, "ok", "no package to check");
        }
      }
    }

    return { osv, github };
  }

  /** NVD confirms the CVEs the other sources found and adds their CVSS score. */
  private async confirm(perPackage: PackageAdvisories[]): Promise<Map<string, NvdRecord>> {
    if (!this.enabled.has("nvd")) {
      return new Map();
    }

    const ids = perPackage.flatMap((p) => p.groups.flatMap((g) => g.flatMap((a) => [a.id, ...a.aliases])));
    const cves = [...new Set(ids.filter((i) => i.startsWith("CVE-")))].sort((a, b) => Strings.compare(a, b));
    const authenticated = Boolean(this.nvdKey);

    if (cves.length === 0) {
      this.statuses.addIdle("nvd", "ok", "no CVE to confirm", { authenticated });

      return new Map();
    }

    const result = await NvdSource.query(cves, { ...this.common, ...(this.nvdKey && { apiKey: this.nvdKey }) });
    const status = this.statuses.add("nvd", cves.length, result, result.records.size, { authenticated });

    if (result.missing.length > 0) {
      const hint = this.nvdKey || this.input.options.offline ? "" : " (set NVD_API_KEY for a 10× higher rate limit)";

      status.message = `${status.message ?? "not checked"}; CVEs not confirmed: ${ShortList.of(result.missing, 10)}${hint}`;
    }

    return result.records;
  }

  /** The packages no source checked, and a cache that could not be written. */
  private noteUnchecked(unchecked: PackageAdvisories[]): void {
    if (unchecked.length > 0) {
      const names = unchecked.map((p) => `${p.pkg.name}@${p.pkg.version}`);

      this.notes.push({
        level: "warning",
        message: `${unchecked.length} package version(s) were not checked by any source: ${ShortList.of(names, 10)}`,
      });
    }

    if (this.cache.writeError) {
      this.notes.push({
        level: "warning",
        message: `The advisory cache ${this.input.options.cacheDir} cannot be written: ${this.cache.writeError}`,
      });
    }
  }

  private uncheckedReason(results: Array<SourceResult | null>): string {
    if (this.input.options.offline) {
      return "offline mode, not in the advisory cache";
    }

    return results.flatMap((r) => (r?.error ? [r.error] : [])).join("; ") || "no source answered for them";
  }
}
