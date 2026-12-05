import type { DependencySourceStatus } from "@qualis/schema";
import { scanManifests } from "./lockfiles.js";
import { packageKey, type FetchLike } from "./sources.js";
import type { DependencyOptions, DependencyNote, DependencyCheck } from "./check-model.js";
import { buildFindings } from "./findings.js";
import { collectPackages } from "./packages.js";
import { completeSources, confirmCves, queryPackageSources, sourceContext, sourceNotes } from "./source-queries.js";
import { groupAdvisories } from "./advisories.js";

export { groupAdvisories, mergeAdvisories, plainText } from "./advisories.js";
export { DEPENDENCY_RULE_ID, ALL_SOURCES, defaultCacheDir } from "./check-model.js";
export type { DependencyOptions, DependencyNote, DependencyIssue, DependencyCheck } from "./check-model.js";
export { compareVersions, inGithubRange, osvFix } from "./versions.js";
export { DEFAULT_SKIPPED_MANIFEST_PATHS, parseNpmLock, parsePnpmLock, parseYarnLock, parseNugetLock, parseProjectFile, parseProjectAssets, parsePackagesConfig, scanManifests } from "./lockfiles.js";
export type { FetchLike } from "./sources.js";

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
  const notes: DependencyNote[] = [];
  const scan = await scanManifests(input.baseDir, input.exclude, options.skipPaths);

  notes.push(...scan.notes);

  const { byKey, packages } = collectPackages(scan, options, notes);
  const ctx = sourceContext(options, input.env ?? process.env, input.fetch ?? (globalThis.fetch as unknown as FetchLike));
  const sources: DependencySourceStatus[] = [];
  const { osv, github } = await queryPackageSources(packages, ctx, sources, notes);

  // Group the advisories of each package by vulnerability.
  const perPackage = packages.map((pkg) => {
    const key = packageKey(pkg);
    const advisories = [...(osv?.advisories.get(key) ?? []), ...(github?.advisories.get(key) ?? [])];

    return { pkg, key, groups: groupAdvisories(advisories) };
  });

  const nvd = await confirmCves(perPackage, ctx, sources);

  completeSources(sources, ctx.enabled, packages.length);
  sourceNotes(sources, notes);

  const unchecked = perPackage.filter((p) => !osv?.advisories.has(p.key) && !github?.advisories.has(p.key));
  // With OSV and GitHub both disabled nothing is searched: the person chose it, and the note above says so.
  const searched = Boolean(osv || github);

  if (unchecked.length > 0 && searched) {
    notes.push({
      level: "warning",
      message: `${unchecked.length} package version(s) were not checked by any source: ${unchecked.slice(0, 10).map((p) => `${p.pkg.name}@${p.pkg.version}`).join(", ")}${unchecked.length > 10 ? ", …" : ""}`,
    });
  }

  if (ctx.cache.writeError) {
    notes.push({ level: "warning", message: `The advisory cache ${options.cacheDir} cannot be written: ${ctx.cache.writeError}` });
  }

  const { vulnerabilities, issues } = buildFindings({ perPackage, byKey, nvd, options, now: input.now ?? new Date(), notes });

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
