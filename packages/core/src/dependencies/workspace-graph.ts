// Dependency graph of a workspace member: walks the edges of a lockfile from the member's package.json.
import { isVersion } from "./versions.js";

export interface PackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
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

export type Edge = { name: string; ref: string; dev: boolean };

/** Breadth-first walk of a dependency graph from the member's own dependencies. */
export function walk(roots: Edge[], resolve: (edge: Edge, from: string | null) => { key: string; name: string; version: string; deps: Edge[]; resolved?: string } | null): MemberPackage[] {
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

export function rootEdges(pkg: PackageJson, refs?: (name: string, range: string) => string): Edge[] {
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
