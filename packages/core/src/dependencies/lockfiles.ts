import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import { XMLParser } from "fast-xml-parser";
import { isInside } from "../files.js";
import { compareStrings, toPosix } from "../paths.js";
import { isVersion } from "./versions.js";
import { findWorkspaceLock, memberPackages, toLockedPackages, type MemberPackage, type PackageJson } from "./workspace.js";

/** Package ecosystems, named as OSV names them. */
export type Ecosystem = "npm" | "NuGet";

/** A package at an exact version, as a manifest of the project declares or locks it. */
export interface LockedPackage {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  /** Manifest the version was read from, relative to the project root. */
  manifest: string;
  /** Line of the package in the manifest (1 when unknown). */
  line: number;
  /** True for a dependency the project declares itself, false for a transitive one; absent when unknown. */
  direct?: boolean;
  /** True for a development-only dependency; absent when unknown. */
  dev?: boolean;
  /** Host of the registry the package comes from, when it is not a public one: a private package. */
  registry?: string;
}

/** Registries whose packages are public: their names may be sent to the advisory databases. */
const PUBLIC_REGISTRIES = new Set(["registry.npmjs.org", "registry.yarnpkg.com", "registry.npmjs.com"]);

/** The host of a registry URL when it is not a public registry, otherwise undefined. */
export function privateRegistry(url: string | undefined): string | undefined {
  if (!url || !/^https?:\/\//i.test(url)) {
    return undefined;
  }

  try {
    const host = new URL(url).hostname.toLowerCase();

    return PUBLIC_REGISTRIES.has(host) ? undefined : host;
  } catch {
    return undefined;
  }
}

export interface ManifestRead {
  path: string;
  ecosystem: Ecosystem;
  kind: string;
  packages: LockedPackage[];
}

export interface ManifestScan {
  manifests: ManifestRead[];
  /** Things the user must know: manifests that cannot be read, versions that cannot be determined. */
  notes: { level: "warning" | "info"; message: string; path?: string }[];
}

const MANIFEST_PATTERNS = [
  "**/package-lock.json",
  "**/npm-shrinkwrap.json",
  "**/pnpm-lock.yaml",
  "**/yarn.lock",
  "**/package.json",
  "**/packages.lock.json",
  "**/obj/project.assets.json",
  "**/*.csproj",
  "**/*.fsproj",
  "**/*.vbproj",
  "**/packages.config",
  "**/Directory.Packages.props",
];

/** Line number (1-based) of the first occurrence of `needle`, 1 when absent. */
function lineOf(text: string, needle: string, from = 0): number {
  const at = text.indexOf(needle, from);

  if (at < 0) {
    return 1;
  }

  let line = 1;

  for (let i = 0; i < at; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
    }
  }

  return line;
}

/** Line numbers of many needles in one pass over the text. */
function lineIndex(text: string): (offset: number) => number {
  const starts = [0];

  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }

  return (offset: number) => {
    let lo = 0;
    let hi = starts.length - 1;

    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;

      if (starts[mid]! <= offset) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    return lo + 1;
  };
}

/** Keeps the first occurrence of each name@version. */
function unique(packages: LockedPackage[]): LockedPackage[] {
  const seen = new Map<string, LockedPackage>();

  for (const p of packages) {
    const key = `${p.name.toLowerCase()}@${p.version}`;
    const existing = seen.get(key);

    if (!existing) {
      seen.set(key, p);
    } else {
      // The same version needed directly and transitively, or by production and dev code.
      if (p.direct) {
        existing.direct = true;
      }

      if (p.dev === false) {
        existing.dev = false;
      }
    }
  }

  return [...seen.values()];
}

// ---------------------------------------------------------------------------
// npm
// ---------------------------------------------------------------------------

interface NpmLock {
  lockfileVersion?: number;
  packages?: Record<string, { name?: string; version?: string; link?: boolean; dev?: boolean; devOptional?: boolean; resolved?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>;
  dependencies?: Record<string, NpmV1Entry>;
}
interface NpmV1Entry {
  version?: string;
  resolved?: string;
  dev?: boolean;
  requires?: Record<string, string>;
  dependencies?: Record<string, NpmV1Entry>;
}

/** Locally linked, git or file dependencies: not published packages, no advisory applies. */
const notFromRegistry = (version: string | undefined, resolved?: string) =>
  !version || !isVersion(version) || (resolved !== undefined && /^(file:|git\+|git:|github:|link:)/.test(resolved));

export function parseNpmLock(text: string, manifest: string): LockedPackage[] {
  const lock = JSON.parse(text) as NpmLock;
  const line = lineIndex(text);
  const out: LockedPackage[] = [];

  if (lock.packages) {
    const root = lock.packages[""] ?? {};
    const direct = new Set([...Object.keys(root.dependencies ?? {}), ...Object.keys(root.devDependencies ?? {}), ...Object.keys(root.optionalDependencies ?? {})]);

    for (const [key, entry] of Object.entries(lock.packages)) {
      const at = key.lastIndexOf("node_modules/");

      if (key === "" || at < 0 || entry.link) {
        // the project itself, workspace members and links
        continue;
      }

      const name = entry.name ?? key.slice(at + "node_modules/".length);

      if (notFromRegistry(entry.version, entry.resolved)) {
        continue;
      }

      out.push({
        ecosystem: "npm",
        name,
        version: entry.version!,
        manifest,
        line: line(Math.max(0, text.indexOf(JSON.stringify(key) + ":"))),
        direct: key === `node_modules/${name}` && direct.has(name),
        dev: Boolean(entry.dev),
        ...(privateRegistry(entry.resolved) && { registry: privateRegistry(entry.resolved)! }),
      });
    }

    return unique(out);
  }

  // lockfileVersion 1: a tree of dependencies.
  const walk = (deps: Record<string, NpmV1Entry>, depth: number, from: number) => {
    for (const [name, entry] of Object.entries(deps)) {
      if (notFromRegistry(entry.version)) {
        continue;
      }

      const offset = text.indexOf(JSON.stringify(name) + ":", from);
      const registry = privateRegistry(entry.resolved);

      out.push({ ecosystem: "npm", name, version: entry.version!, manifest, line: line(Math.max(0, offset)), ...(depth > 0 && { direct: false }), dev: Boolean(entry.dev), ...(registry && { registry }) });

      if (entry.dependencies) {
        walk(entry.dependencies, depth + 1, Math.max(0, offset));
      }
    }
  };

  walk(lock.dependencies ?? {}, 0, 0);

  return unique(out);
}

/** pnpm-lock.yaml, lockfile versions 5 to 9. Reads the keys of the `packages` section. */
export function parsePnpmLock(text: string, manifest: string): LockedPackage[] {
  const lines = text.split(/\r?\n/);
  const out: LockedPackage[] = [];
  let inPackages = false;
  let current: LockedPackage | null = null;

  for (const [i, raw] of lines.entries()) {
    if (/^\S/.test(raw)) {
      inPackages = /^packages:\s*$/.test(raw);
      current = null;
      continue;
    }

    if (!inPackages) {
      continue;
    }

    const key = /^ {2}(\S.*):\s*$/.exec(raw);

    if (key) {
      current = null;
      let id = key[1]!.replace(/^['"]|['"]$/g, "").replace(/^\//, "");

      id = id.replace(/\(.*$/, ""); // peer dependency suffix (v6+)
      let name: string;
      let version: string;
      // v5: /name/version or /@scope/name/version_peer; v6+: name@version
      const v5 = /^((?:@[^/@]+\/)?[^/@]+)\/(\d[^/_]*)(?:_.+)?$/.exec(id);
      const at = id.lastIndexOf("@");

      if (v5) {
        name = v5[1]!;
        version = v5[2]!;
      } else if (at > 0) {
        name = id.slice(0, at);
        version = id.slice(at + 1);
      } else {
        continue;
      }

      if (!isVersion(version) || name.includes(":")) {
        continue;
      }

      current = { ecosystem: "npm", name, version, manifest, line: i + 1 };
      out.push(current);
      continue;
    }

    const tarball = current && /^ {4}resolution:.*\btarball:\s*['"]?([^,}'"\s]+)/.exec(raw);

    if (current && tarball && privateRegistry(tarball[1])) {
      current.registry = privateRegistry(tarball[1])!;
    }

    if (current && /^ {4}dev:\s*true\s*$/.test(raw)) {
      current.dev = true;
    } else if (current && /^ {4}dev:\s*false\s*$/.test(raw)) {
      current.dev = false;
    }
  }

  return unique(out);
}

/** yarn.lock, classic (v1) and Berry. */
export function parseYarnLock(text: string, manifest: string): LockedPackage[] {
  const lines = text.split(/\r?\n/);
  const out: LockedPackage[] = [];
  let entry: { name: string; line: number; skip: boolean } | null = null;
  let last: LockedPackage | null = null;

  for (const [i, raw] of lines.entries()) {
    if (raw.startsWith("#") || raw.trim() === "") {
      continue;
    }

    if (/^\S/.test(raw)) {
      entry = null;
      last = null;

      if (raw.startsWith("__metadata")) {
        continue;
      }

      const first = raw.replace(/:\s*$/, "").split(",")[0]!.trim().replace(/^"|"$/g, "");
      const at = first.indexOf("@", 1);

      if (at <= 0) {
        continue;
      }

      const spec = first.slice(at + 1);

      entry = { name: first.slice(0, at), line: i + 1, skip: /^(workspace|file|link|portal|git|github|https?):/.test(spec) || spec.includes("#") };
      continue;
    }

    const m = /^ {2}version:?\s+"?([^"\s]+)"?\s*$/.exec(raw);

    if (entry && m) {
      if (!entry.skip && isVersion(m[1]!)) {
        out.push((last = { ecosystem: "npm", name: entry.name, version: m[1]!, manifest, line: entry.line }));
      }

      entry = null;
      continue;
    }

    // classic: resolved "https://host/…"; Berry: resolution: "name@npm:1.0.0" (registry in .yarnrc.yml, see npmrcScopes)
    const resolved = /^ {2}resolved:?\s+"?([^"\s#]+)/.exec(raw);

    if (last && resolved && privateRegistry(resolved[1])) {
      last.registry = privateRegistry(resolved[1])!;
    }
  }

  return unique(out);
}

// ---------------------------------------------------------------------------
// NuGet
// ---------------------------------------------------------------------------

export function parseNugetLock(text: string, manifest: string): LockedPackage[] {
  const lock = JSON.parse(text) as { dependencies?: Record<string, Record<string, { type?: string; resolved?: string }>> };
  const out: LockedPackage[] = [];

  for (const [framework, deps] of Object.entries(lock.dependencies ?? {})) {
    const from = text.indexOf(JSON.stringify(framework));

    for (const [name, entry] of Object.entries(deps)) {
      if (entry.type === "Project" || !entry.resolved || !isVersion(entry.resolved)) {
        continue;
      }

      out.push({ ecosystem: "NuGet", name, version: entry.resolved, manifest, line: lineOf(text, JSON.stringify(name) + ":", Math.max(0, from)), direct: entry.type === "Direct" });
    }
  }

  return unique(out);
}

/** `obj/project.assets.json` written by `dotnet restore`: every package, transitive ones included. */
export function parseProjectAssets(text: string): { projectPath: string | null; packages: Omit<LockedPackage, "manifest" | "line">[] } {
  const assets = JSON.parse(text) as {
    libraries?: Record<string, { type?: string }>;
    project?: { restore?: { projectPath?: string }; frameworks?: Record<string, { dependencies?: Record<string, unknown> }> };
  };
  const direct = new Set<string>();

  for (const fw of Object.values(assets.project?.frameworks ?? {})) {
    for (const name of Object.keys(fw.dependencies ?? {})) {
      direct.add(name.toLowerCase());
    }
  }

  const packages: Omit<LockedPackage, "manifest" | "line">[] = [];

  for (const [key, lib] of Object.entries(assets.libraries ?? {})) {
    if (lib.type !== "package") {
      continue;
    }

    const slash = key.lastIndexOf("/");
    const name = key.slice(0, slash);
    const version = key.slice(slash + 1);

    if (!isVersion(version)) {
      continue;
    }

    packages.push({ ecosystem: "NuGet", name, version, direct: direct.has(name.toLowerCase()) });
  }

  return { projectPath: assets.project?.restore?.projectPath ?? null, packages };
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", isArray: (name) => ["ItemGroup", "PackageReference", "PackageVersion", "package"].includes(name) });

type XmlItem = Record<string, unknown>;
const attr = (item: XmlItem, name: string): string | undefined => {
  const v = item[`@${name}`] ?? item[name];

  return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : undefined;
};
const itemsOf = (doc: unknown, element: string): XmlItem[] => {
  const project = (doc as { Project?: { ItemGroup?: XmlItem[] } }).Project;

  return (project?.ItemGroup ?? []).flatMap((g) => (g[element] as XmlItem[] | undefined) ?? []);
};

/** Central package management versions (`Directory.Packages.props`). */
export function parsePackageVersions(text: string): Map<string, string> {
  const versions = new Map<string, string>();

  for (const item of itemsOf(xml.parse(text), "PackageVersion")) {
    const name = attr(item, "Include");
    const version = attr(item, "Version");

    if (name && version) {
      versions.set(name.toLowerCase(), version);
    }
  }

  return versions;
}

/** Package references of a project file: the versions it asks for (direct dependencies only). */
export function parseProjectFile(text: string, manifest: string, central: Map<string, string>): { packages: LockedPackage[]; unresolved: string[] } {
  const packages: LockedPackage[] = [];
  const unresolved: string[] = [];

  for (const item of itemsOf(xml.parse(text), "PackageReference")) {
    const name = attr(item, "Include");

    if (!name) {
      continue;
    }

    const version = attr(item, "VersionOverride") ?? attr(item, "Version") ?? central.get(name.toLowerCase());
    // `[1.2.3]` pins an exact version; ranges and floating versions do not say which version is used.
    const exact = version?.replace(/^\[([^,\]]+)\]$/, "$1");

    if (!exact || !isVersion(exact)) {
      unresolved.push(`${name}${version ? ` ${version}` : ""}`);
      continue;
    }

    packages.push({ ecosystem: "NuGet", name, version: exact, manifest, line: lineOf(text, `"${name}"`), direct: true });
  }

  return { packages: unique(packages), unresolved };
}

/** Legacy `packages.config`. */
export function parsePackagesConfig(text: string, manifest: string): LockedPackage[] {
  const doc = xml.parse(text) as { packages?: { package?: XmlItem[] } };
  const out: LockedPackage[] = [];

  for (const item of doc.packages?.package ?? []) {
    const name = attr(item, "id");
    const version = attr(item, "version");

    if (!name || !version || !isVersion(version)) {
      continue;
    }

    out.push({ ecosystem: "NuGet", name, version, manifest, line: lineOf(text, `"${name}"`), direct: true, ...(attr(item, "developmentDependency") === "true" && { dev: true }) });
  }

  return unique(out);
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/**
 * Finds and reads the dependency manifests of a project. For each folder the most precise source wins:
 * a lockfile over the versions a project file asks for. Nothing is left out silently: every manifest that
 * cannot be read, and every package whose version cannot be determined, is a note.
 */
/**
 * Folders whose manifests are not the project's dependencies: test fixtures, examples, samples and documentation.
 * Their lockfiles describe what a test or an example installs, not what the project ships.
 */
export const DEFAULT_SKIPPED_MANIFEST_PATHS = [
  "**/test/**",
  "**/tests/**",
  "**/__tests__/**",
  "**/fixtures/**",
  "**/__fixtures__/**",
  "**/testdata/**",
  "**/example/**",
  "**/examples/**",
  "**/sample/**",
  "**/samples/**",
  "**/docs/**",
];

export async function scanManifests(baseDir: string, exclude: string[], skipPaths: string[] = DEFAULT_SKIPPED_MANIFEST_PATHS): Promise<ManifestScan> {
  const found = (
    await fg(MANIFEST_PATTERNS, {
      cwd: baseDir,
      dot: true,
      // Links are listed too, so that one leading outside the project is reported below.
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**", "**/.git/**", "**/.qualis/**", "**/bin/**", ...exclude],
    })
  )
    .filter((f) => !f.endsWith("/"))
    .map(toPosix)
    .sort(compareStrings);
  const notes: ManifestScan["notes"] = [];
  const manifests: ManifestRead[] = [];

  if (skipPaths.length > 0) {
    const skipped = picomatch(skipPaths, { dot: true });
    const kept = found.filter((f) => !skipped(f));
    const left = found.filter((f) => skipped(f) && path.posix.basename(f) !== "package.json");

    if (left.length > 0) {
      notes.push({
        level: "info",
        message:
          `${left.length} manifest(s) in test, fixture, example or documentation folders are not the project's dependencies and were not checked: ` +
          `${left.slice(0, 5).join(", ")}${left.length > 5 ? ", …" : ""} (dependencies.skipPaths)`,
      });
    }

    found.splice(0, found.length, ...kept);
  }

  // A manifest that is a link to a file outside the project is not read (untrusted repositories).
  const realBase = await realpath(baseDir);
  const inside: string[] = [];

  for (const f of found) {
    if (await isInside(realBase, path.join(baseDir, f))) {
      inside.push(f);
    } else {
      notes.push({ level: "warning", message: `${f} is a symbolic link to a path outside the project: not read, its dependencies are not checked`, path: f });
    }
  }

  found.splice(0, found.length, ...inside);
  const read = async (rel: string) => readFile(path.join(baseDir, rel), "utf8").then((t) => t.replace(/^﻿/, ""));
  const dirOf = (rel: string) => path.posix.dirname(rel);
  const byDir = new Map<string, Set<string>>();

  for (const f of found) {
    const dir = dirOf(f);

    byDir.set(dir, (byDir.get(dir) ?? new Set()).add(path.posix.basename(f)));
  }

  const attempt = async (rel: string, ecosystem: Ecosystem, kind: string, parse: (text: string) => LockedPackage[]) => {
    try {
      manifests.push({ path: rel, ecosystem, kind, packages: parse(await read(rel)) });
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${kind} ${rel}, its dependencies are not checked: ${(error as Error).message}`, path: rel });
    }
  };

  // npm: one lockfile per folder; a package.json without one is reported.
  for (const [dir, names] of byDir) {
    const lock = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"].find((n) => names.has(n));
    const rel = (n: string) => (dir === "." ? n : `${dir}/${n}`);

    if (lock === "pnpm-lock.yaml") {
      await attempt(rel(lock), "npm", "pnpm lockfile", (t) => parsePnpmLock(t, rel(lock)));
    } else if (lock === "yarn.lock") {
      await attempt(rel(lock), "npm", "yarn lockfile", (t) => parseYarnLock(t, rel(lock)));
    } else if (lock) {
      await attempt(rel(lock), "npm", "npm lockfile", (t) => parseNpmLock(t, rel(lock)));
    } else if (names.has("package.json")) {
      const pkg = rel("package.json");

      try {
        const text = await read(pkg);
        const json = JSON.parse(text) as PackageJson;
        const count = Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.optionalDependencies }).length;

        if (count > 0 && !(await coveredByAncestorLock(dir, byDir, read))) {
          // A workspace member: the lockfile is in the workspace root, above the project.
          const workspace = findWorkspaceLock(path.join(baseDir, dir));
          const lockName = workspace ? toPosix(path.relative(baseDir, workspace.file)) : "";
          let members: MemberPackage[] | null = null;

          if (workspace) {
            try {
              members = memberPackages(workspace.file, (await readFile(workspace.file, "utf8")).replace(/^\uFEFF/, ""), workspace.member, json);

              if (!members) {
                notes.push({ level: "warning", message: `${pkg}: the workspace lockfile ${lockName} does not list this folder (${workspace.member}) as a workspace member, so its dependencies are not checked; run the package manager's install in the workspace root`, path: pkg });
              }
            } catch (error) {
              notes.push({ level: "warning", message: `Cannot read the workspace lockfile ${lockName} of ${pkg}, its dependencies are not checked: ${(error as Error).message}`, path: pkg });
            }
          }

          if (members) {
            manifests.push({ path: pkg, ecosystem: "npm", kind: `workspace lockfile ${lockName}`, packages: toLockedPackages(members, pkg, text, workspace!.file) });
            notes.push({ level: "info", message: `${pkg}: versions read from the workspace lockfile ${lockName} (${members.length} packages used by this project)`, path: pkg });
          } else if (!workspace) {
            notes.push({ level: "warning", message: `${pkg} declares ${count} dependencies but has no lockfile (package-lock.json, pnpm-lock.yaml or yarn.lock), here or in its workspace root: their versions are not known, so they are not checked for vulnerabilities`, path: pkg });
          }
        }
      } catch {
        // not a package manifest of ours to judge
      }
    }
  }

  // NuGet.
  const central = new Map<string, string>();

  for (const f of found.filter((f) => path.posix.basename(f) === "Directory.Packages.props")) {
    try {
      for (const [k, v] of parsePackageVersions(await read(f))) {
        central.set(k, v);
      }
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${f}: ${(error as Error).message}`, path: f });
    }
  }

  const projectFiles = found.filter((f) => /\.(cs|fs|vb)proj$/i.test(f));
  const covered = new Set<string>();

  for (const assetsFile of found.filter((f) => f.endsWith("obj/project.assets.json"))) {
    try {
      const assets = parseProjectAssets(await read(assetsFile));
      const projectRel = assets.projectPath ? toPosix(path.relative(baseDir, assets.projectPath)) : null;
      const project = projectRel && projectFiles.includes(projectRel) ? projectRel : projectFiles.find((p) => dirOf(p) === dirOf(dirOf(assetsFile)));

      if (!project) {
        continue;
      }

      // A project with a NuGet lockfile is read from the lockfile below.
      if (byDir.get(dirOf(project))?.has("packages.lock.json")) {
        continue;
      }

      const text = await read(project);

      covered.add(project);
      manifests.push({
        path: project,
        ecosystem: "NuGet",
        kind: "restored .NET project (obj/project.assets.json)",
        packages: assets.packages.map((p) => ({ ...p, manifest: project, line: p.direct ? lineOf(text, `"${p.name}"`) : 1 })),
      });
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${assetsFile}: ${(error as Error).message}`, path: assetsFile });
    }
  }

  for (const lock of found.filter((f) => path.posix.basename(f) === "packages.lock.json")) {
    await attempt(lock, "NuGet", "NuGet lockfile", (t) => parseNugetLock(t, lock));

    for (const p of projectFiles) {
      if (dirOf(p) === dirOf(lock)) {
        covered.add(p);
      }
    }
  }

  for (const project of projectFiles) {
    if (covered.has(project)) {
      continue;
    }

    try {
      const { packages, unresolved } = parseProjectFile(await read(project), project, central);

      if (packages.length > 0) {
        manifests.push({ path: project, ecosystem: "NuGet", kind: ".NET project file", packages });
        notes.push({
          level: "info",
          message: `${project}: only the ${packages.length} direct package reference(s) are checked; restore the project (dotnet restore) or enable a NuGet lockfile to check the transitive packages too`,
          path: project,
        });
      }

      if (unresolved.length > 0) {
        notes.push({ level: "warning", message: `${project}: the version of ${unresolved.join(", ")} is a range or is missing, so it is not checked; restore the project or pin the version`, path: project });
      }
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${project}, its dependencies are not checked: ${(error as Error).message}`, path: project });
    }
  }

  for (const config of found.filter((f) => path.posix.basename(f) === "packages.config")) {
    await attempt(config, "NuGet", "packages.config", (t) => parsePackagesConfig(t, config));
  }

  // Registry settings are read like the manifests: only from inside the project.
  await markPrivateRegistries(manifests, async (rel) => ((await isInside(realBase, path.join(baseDir, rel))) ? read(rel) : Promise.reject(new Error("outside"))));
  manifests.sort((a, b) => compareStrings(a.path, b.path));

  return { manifests, notes };
}

/** Registries configured for a folder: the default one and those of scopes (`@acme`), private ones only. */
interface RegistryConfig {
  all?: string;
  scopes: Map<string, string>;
}

/** Reads `.npmrc` (`registry=`, `@scope:registry=`) and `.yarnrc.yml` (`npmRegistryServer`, `npmScopes`). */
export function parseRegistryConfig(npmrc: string | null, yarnrc: string | null): RegistryConfig {
  const config: RegistryConfig = { scopes: new Map() };

  for (const raw of (npmrc ?? "").split(/\r?\n/)) {
    const m = /^\s*(?:(@[^:\s]+):)?registry\s*=\s*(\S+)/.exec(raw);
    const host = m && privateRegistry(m[2]);

    if (!m || !host) {
      continue;
    }

    if (m[1]) {
      config.scopes.set(m[1].toLowerCase(), host);
    } else {
      config.all = host;
    }
  }

  let scope: string | null = null;

  for (const raw of (yarnrc ?? "").split(/\r?\n/)) {
    const top = /^npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw);

    if (top && privateRegistry(top[1])) {
      config.all = privateRegistry(top[1])!;
    }

    const scopeLine = /^ {2}["']?@?([^"':\s]+)["']?:\s*$/.exec(raw);

    if (scopeLine) {
      scope = `@${scopeLine[1]!.toLowerCase()}`;
    } else if (/^\S/.test(raw)) {
      scope = null;
    }

    const server = /^ {4}npmRegistryServer:\s*["']?([^"'\s]+)/.exec(raw);

    if (scope && server && privateRegistry(server[1])) {
      config.scopes.set(scope, privateRegistry(server[1])!);
    }
  }

  return config;
}

/** Marks the npm packages of a manifest that a private registry of the folder serves (`.npmrc`, `.yarnrc.yml`). */
async function markPrivateRegistries(manifests: ManifestRead[], read: (rel: string) => Promise<string>): Promise<void> {
  const configs = new Map<string, RegistryConfig>();
  const configOf = async (dir: string): Promise<RegistryConfig> => {
    let config = configs.get(dir);

    if (!config) {
      const at = (name: string) => (dir === "." ? name : `${dir}/${name}`);
      const [npmrc, yarnrc] = await Promise.all([read(at(".npmrc")).catch(() => null), read(at(".yarnrc.yml")).catch(() => null)]);

      config = parseRegistryConfig(npmrc, yarnrc);
      configs.set(dir, config);
    }

    return config;
  };

  for (const m of manifests.filter((m) => m.ecosystem === "npm")) {
    // The manifest's folder, then the project root (settings of a workspace root apply to its members).
    const own = await configOf(path.posix.dirname(m.path));
    const root = await configOf(".");

    for (const p of m.packages) {
      if (p.registry) {
        continue;
      }

      const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
      const host = (scope && (own.scopes.get(scope) ?? root.scopes.get(scope))) || own.all || root.all;

      if (host) {
        p.registry = host;
      }
    }
  }
}

/**
 * True when the lockfile of a parent folder (inside the project) locks this folder too: it names the folder as a
 * workspace member (pnpm importers, npm `packages` keys, yarn `workspace:` entries). A parent lockfile that does
 * not name it does not lock its dependencies, so its package.json is reported like one without a lockfile.
 */
async function coveredByAncestorLock(dir: string, byDir: Map<string, Set<string>>, read: (rel: string) => Promise<string>): Promise<boolean> {
  let d = dir;

  while (d !== "." && d !== "/" && d !== "") {
    d = path.posix.dirname(d);
    const names = byDir.get(d);
    const lock = names && ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"].find((n) => names.has(n));

    if (!lock) {
      continue;
    }

    const member = d === "." ? dir : dir.slice(d.length + 1);

    try {
      const text = await read(d === "." ? lock : `${d}/${lock}`);
      const quoted = (q: string) => text.includes(`${q}${member}${q}`);

      if (quoted('"') || quoted("'") || new RegExp(`^\\s+${member.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\s*$`, "m").test(text) || text.includes(`workspace:${member}`)) {
        return true;
      }
    } catch {
      return true; // an unreadable lockfile is reported where it is read
    }
  }

  return false;
}
