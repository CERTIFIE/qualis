import { existsSync, lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseRegistryConfig, privateRegistry, type LockedPackage } from "./lockfiles.js";
import { isVersion } from "./versions.js";

/**
 * Workspace members (npm, pnpm and yarn workspaces) have no lockfile of their own: the lockfile is in the
 * workspace root, which may be above the analysed project. This module finds that lockfile and reads from
 * it only the packages the member uses: its own dependencies and theirs, transitively.
 */

const LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"] as const;
/** Folders climbed at most from the project to its workspace root. */
const MAX_LEVELS = 8;

export interface WorkspaceLock {
  /** Absolute path of the lockfile. */
  file: string;
  /** Path of the member folder relative to the lockfile's folder, forward slashes. */
  member: string;
}

interface PackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
}

const readJson = (file: string): PackageJson | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, "")) as PackageJson;
  } catch {
    return null;
  }
};

/** True when the folder declares a workspace (or is the root of the git work tree). */
function isWorkspaceRoot(dir: string): boolean {
  if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    return true;
  }

  const pkg = existsSync(path.join(dir, "package.json")) ? readJson(path.join(dir, "package.json")) : null;

  return Boolean(pkg?.workspaces);
}

/**
 * The lockfile of the workspace the folder belongs to, looked up in the parent folders. Only a folder
 * that declares a workspace (`workspaces` in package.json, pnpm-workspace.yaml) or is the root of the
 * git work tree counts, and the climb stops at the git root: an unrelated lockfile higher up is never used.
 */
export function findWorkspaceLock(projectDir: string): WorkspaceLock | null {
  const project = path.resolve(projectDir);

  if (existsSync(path.join(project, ".git"))) {
    // the project is the repository root
    return null;
  }

  let dir = project;

  for (let i = 0; i < MAX_LEVELS; i++) {
    const parent = path.dirname(dir);

    if (parent === dir) {
      return null;
    }

    dir = parent;
    // A real file: a link could lead anywhere.
    const lock = LOCKFILES.find((l) => {
      try {
        return lstatSync(path.join(dir, l)).isFile();
      } catch {
        return false;
      }
    });
    const gitRoot = existsSync(path.join(dir, ".git"));

    if (lock && (gitRoot || isWorkspaceRoot(dir))) {
      return { file: path.join(dir, lock), member: path.relative(dir, project).split(path.sep).join("/") };
    }

    if (gitRoot) {
      return null;
    }
  }

  return null;
}

/** A package of the member's dependency tree, before its manifest and line are known. */
export interface MemberPackage {
  name: string;
  version: string;
  direct: boolean;
  dev: boolean;
  /** Direct dependency that brings it in (itself for a direct one). */
  via: string;
  /** Where the lockfile says it was downloaded from, when it says so. */
  resolved?: string;
}

type Edge = { name: string; ref: string; dev: boolean };

/** Breadth-first walk of a dependency graph from the member's own dependencies. */
function walk(roots: Edge[], resolve: (edge: Edge, from: string | null) => { key: string; name: string; version: string; deps: Edge[]; resolved?: string } | null): MemberPackage[] {
  const out = new Map<string, MemberPackage>();
  const queue: { edge: Edge; from: string | null; via: string; dev: boolean; direct: boolean }[] = roots.map((edge) => ({ edge, from: null, via: edge.name, dev: edge.dev, direct: true }));
  const seen = new Map<string, boolean>(); // key -> reached from production code

  while (queue.length > 0) {
    const item = queue.shift()!;
    const node = resolve(item.edge, item.from);

    if (!node) {
      continue;
    }

    const before = seen.get(node.key);

    if (before === true || (before === false && item.dev)) {
      continue;
    }

    seen.set(node.key, !item.dev);
    const id = `${node.name}@${node.version}`;
    const existing = out.get(id);

    if (!existing) {
      out.set(id, { name: node.name, version: node.version, direct: item.direct, dev: item.dev, via: item.via, ...(node.resolved && { resolved: node.resolved }) });
    } else {
      if (!item.dev) {
        existing.dev = false;
      }

      if (item.direct) {
        existing.direct = true;
      }
    }

    for (const dep of node.deps) {
      queue.push({ edge: dep, from: node.key, via: item.via, dev: item.dev, direct: false });
    }
  }

  return [...out.values()].filter((p) => isVersion(p.version));
}

function rootEdges(pkg: PackageJson, refs?: (name: string, range: string) => string): Edge[] {
  const edges: Edge[] = [];
  const add = (deps: Record<string, string> | undefined, dev: boolean) => {
    for (const [name, range] of Object.entries(deps ?? {})) {
      if (!edges.some((e) => e.name === name)) {
        edges.push({ name, ref: refs ? refs(name, range) : range, dev });
      }
    }
  };

  add(pkg.dependencies, false);
  add(pkg.optionalDependencies, false);
  add(pkg.devDependencies, true);

  return edges;
}

// ---------------------------------------------------------------------------
// npm (lockfile versions 2 and 3)
// ---------------------------------------------------------------------------

type NpmEntry = { name?: string; version?: string; link?: boolean; resolved?: string; dependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; devDependencies?: Record<string, string> };

export function npmMemberPackages(text: string, member: string, pkg: PackageJson): MemberPackage[] | null {
  const lock = JSON.parse(text) as { packages?: Record<string, NpmEntry> };
  const packages = lock.packages;

  if (!packages || !packages[member]) {
    return null;
  }

  const memberEntry = packages[member]!;
  const roots = rootEdges({ dependencies: memberEntry.dependencies ?? pkg.dependencies, optionalDependencies: memberEntry.optionalDependencies ?? pkg.optionalDependencies, devDependencies: memberEntry.devDependencies ?? pkg.devDependencies });
  // Node resolution: <from>/node_modules/<name>, then the same in every parent folder.
  const up = (dir: string): string => {
    const nested = /^(.*?)\/?node_modules\/(?:@[^/]+\/)?[^/]+$/.exec(dir);

    if (nested) {
      return nested[1]!;
    }

    const slash = dir.lastIndexOf("/");

    return slash >= 0 ? dir.slice(0, slash) : "";
  };
  const locate = (name: string, from: string): string | null => {
    for (let dir = from; ; dir = up(dir)) {
      const key = dir ? `${dir}/node_modules/${name}` : `node_modules/${name}`;

      if (packages[key]) {
        return key;
      }

      if (!dir) {
        return null;
      }
    }
  };

  return walk(roots, (edge, from) => {
    let key = locate(edge.name, from ?? member);

    if (!key) {
      return null;
    }

    let entry = packages[key]!;

    if (entry.link && entry.resolved !== undefined) {
      // A workspace package: its code ships with the member, so its dependencies count.
      key = entry.resolved;
      entry = packages[key] ?? {};

      return { key, name: edge.name, version: "", deps: rootEdges({ dependencies: entry.dependencies, optionalDependencies: entry.optionalDependencies }) };
    }

    if (!entry.version || /^(file:|git)/.test(entry.resolved ?? "")) {
      return null;
    }

    return { key, name: entry.name ?? edge.name, version: entry.version, deps: rootEdges({ dependencies: entry.dependencies, optionalDependencies: entry.optionalDependencies }), ...(entry.resolved && { resolved: entry.resolved }) };
  });
}

// ---------------------------------------------------------------------------
// pnpm
// ---------------------------------------------------------------------------

type YamlMap = { [key: string]: YamlMap | string };

/** Reads the block mappings of a YAML file such as pnpm-lock.yaml (sequences and flow values kept as text). */
export function parseBlockYaml(text: string): YamlMap {
  const root: YamlMap = {};
  const stack: { indent: number; map: YamlMap }[] = [{ indent: -1, map: root }];

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trimStart().startsWith("#") || raw.trimStart().startsWith("- ")) {
      continue;
    }

    const indent = raw.length - raw.trimStart().length;
    const m = /^('(?:[^']|'')*'|"(?:[^"\\]|\\.)*"|[^:]+?):(?:\s+(.*))?$/.exec(raw.trim());

    if (!m) {
      continue;
    }

    const key = m[1]!.replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");

    while (stack.length > 1 && stack.at(-1)!.indent >= indent) {
      stack.pop();
    }

    const parent = stack.at(-1)!.map;
    const value = m[2]?.trim();

    if (value === undefined || value === "") {
      const child: YamlMap = {};

      parent[key] = child;
      stack.push({ indent, map: child });
    } else {
      parent[key] = value.replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
    }
  }

  return root;
}

const asMap = (v: YamlMap | string | undefined): YamlMap => (v && typeof v === "object" ? v : {});

export function pnpmMemberPackages(text: string, member: string): MemberPackage[] | null {
  const doc = parseBlockYaml(text);
  const importers = asMap(doc["importers"]);
  const importer = importers[member === "" ? "." : member];

  if (!importer || typeof importer !== "object") {
    return null;
  }

  const snapshots = asMap(doc["snapshots"]);
  const packages = asMap(doc["packages"]);
  const versionOf = (v: YamlMap | string) => (typeof v === "string" ? v : typeof v["version"] === "string" ? (v["version"] as string) : "");
  const edges = (node: YamlMap, devToo: boolean): Edge[] => {
    const out: Edge[] = [];

    for (const [section, dev] of [["dependencies", false], ["optionalDependencies", false], ...(devToo ? [["devDependencies", true]] : [])] as [string, boolean][]) {
      for (const [name, v] of Object.entries(asMap(node[section]))) {
        out.push({ name, ref: versionOf(v), dev });
      }
    }

    return out;
  };

  return walk(edges(importer, true), (edge, from) => {
    const ref = edge.ref;

    if (ref.startsWith("link:")) {
      // Another workspace package: follow its own dependencies.
      const target = path.posix.normalize(path.posix.join(from?.startsWith("importer:") ? from.slice(9) : member, ref.slice(5)));
      const other = importers[target === "." ? "." : target];

      if (!other || typeof other !== "object") {
        return null;
      }

      return { key: `importer:${target}`, name: edge.name, version: "", deps: edges(other, false) };
    }

    // Alias (`/name@1.0.0` or `name@1.0.0`) or plain version, with peer suffix.
    const alias = /^\/?((?:@[^/@]+\/)?[^/@(]+)@(.+)$/.exec(ref);
    const name = alias ? alias[1]! : edge.name;
    const full = alias ? alias[2]! : ref;
    const version = full.replace(/\(.*$/, "").replace(/_.*$/, "");
    const candidates = [`${name}@${full}`, `/${name}@${full}`, `/${name}/${full}`];
    const key = candidates.find((k) => k in snapshots) ?? candidates.find((k) => k in packages);
    const node = key ? asMap(snapshots[key] ?? packages[key]) : {};
    // The resolution (with the tarball URL of a non-default registry) is in `packages`, without the peer suffix.
    const meta = [`${name}@${version}`, `/${name}@${version}`, `/${name}/${version}`].map((k) => packages[k]).find((v) => v !== undefined) ?? (key ? packages[key] : undefined);
    const resolution = typeof meta === "object" && typeof meta["resolution"] === "string" ? meta["resolution"] : "";
    const tarball = /\btarball:\s*['"]?([^,}'"\s]+)/.exec(resolution)?.[1];

    return { key: key ?? `${name}@${full}`, name, version, deps: edges(node, false), ...(tarball && { resolved: tarball }) };
  });
}

// ---------------------------------------------------------------------------
// yarn (classic and Berry)
// ---------------------------------------------------------------------------

interface YarnEntry {
  version: string;
  resolved?: string;
  dependencies: Record<string, string>;
}

function parseYarnEntries(text: string): Map<string, YarnEntry> {
  const byDescriptor = new Map<string, YarnEntry>();
  let current: YarnEntry | null = null;
  let inDeps = false;

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.startsWith("#")) {
      continue;
    }

    if (/^\S/.test(raw)) {
      inDeps = false;
      current = { version: "", dependencies: {} };

      for (const d of raw.replace(/:\s*$/, "").split(",")) {
        byDescriptor.set(d.trim().replace(/^"|"$/g, ""), current);
      }

      continue;
    }

    if (!current) {
      continue;
    }

    const indent = raw.length - raw.trimStart().length;
    const line = raw.trim();

    if (indent === 2) {
      inDeps = /^(dependencies|optionalDependencies):?$/.test(line);
      const v = /^version:?\s+"?([^"\s]+)"?$/.exec(line);

      if (v) {
        current.version = v[1]!;
      }

      const r = /^resolved:?\s+"?([^"\s#]+)/.exec(line);

      if (r) {
        current.resolved = r[1]!;
      }
    } else if (indent === 4 && inDeps) {
      const d = /^("?)(@?[^"\s:]+)\1:?\s+"?([^"]+?)"?$/.exec(line);

      if (d) {
        current.dependencies[d[2]!] = d[3]!;
      }
    }
  }

  return byDescriptor;
}

export function yarnMemberPackages(text: string, pkg: PackageJson): MemberPackage[] {
  const entries = parseYarnEntries(text);
  const lookup = (name: string, range: string) => entries.get(`${name}@${range}`) ?? entries.get(`${name}@npm:${range}`) ?? (range.startsWith("npm:") ? entries.get(`${name}@${range.slice(4)}`) : undefined);

  return walk(rootEdges(pkg), (edge) => {
    const entry = lookup(edge.name, edge.ref);

    if (!entry || /^(workspace|file|link|portal):/.test(edge.ref)) {
      return null;
    }

    return { key: `${edge.name}@${entry.version}`, name: edge.name, version: entry.version, deps: Object.entries(entry.dependencies).map(([name, ref]) => ({ name, ref, dev: false })), ...(entry.resolved && { resolved: entry.resolved }) };
  });
}

/** The packages of a workspace member, read from the workspace lockfile; null when the lockfile does not list the member. */
export function memberPackages(lockFile: string, lockText: string, member: string, pkg: PackageJson): MemberPackage[] | null {
  const base = path.basename(lockFile);

  if (base === "pnpm-lock.yaml") {
    return pnpmMemberPackages(lockText, member);
  }

  if (base === "yarn.lock") {
    return yarnMemberPackages(lockText, pkg);
  }

  return npmMemberPackages(lockText, member, pkg);
}

/** Line of `"name":` in a package.json (1 when absent). */
export function lineInPackageJson(text: string, name: string): number {
  const at = text.indexOf(`${JSON.stringify(name)}:`);

  if (at < 0) {
    return 1;
  }

  return text.slice(0, at).split("\n").length;
}

export type { PackageJson };

/** A real file's content (not a link), or null. */
function readPlain(file: string): string | null {
  try {
    return lstatSync(file).isFile() ? readFileSync(file, "utf8") : null;
  } catch {
    return null;
  }
}

/**
 * The member's packages as locked packages of its package.json. A package served by a private registry (its
 * `resolved` URL, or the registry the workspace root's `.npmrc` / `.yarnrc.yml` sets for it) is marked as such,
 * so that its name is never sent to the advisory databases.
 */
export function toLockedPackages(members: MemberPackage[], manifest: string, text: string, lockFile: string): LockedPackage[] {
  const root = path.dirname(lockFile);
  const config = parseRegistryConfig(readPlain(path.join(root, ".npmrc")), readPlain(path.join(root, ".yarnrc.yml")));

  return members.map((p) => {
    const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
    const registry = privateRegistry(p.resolved) ?? ((scope && config.scopes.get(scope)) || config.all);

    return {
      ecosystem: "npm",
      name: p.name,
      version: p.version,
      manifest,
      line: lineInPackageJson(text, p.via),
      direct: p.direct,
      dev: p.dev,
      ...(registry && { registry }),
    };
  });
}
