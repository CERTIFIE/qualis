import { Versions } from "../versions.js";
import type { MemberPackage } from "./member-package.js";
import type { PackageJson } from "./package-json.js";

/** A dependency as its dependent declares it: a name, a reference (range, version or link) and whether it is dev. */
export type Edge = { name: string; ref: string; dev: boolean };

/** A package a lockfile resolves an edge to; `key` identifies it in the lockfile. */
export type GraphNode = { key: string; name: string; version: string; deps: Edge[]; resolved?: string };

/** How a lockfile resolves an edge, given the key of the package that declares it (null for the member). */
export type Resolver = (edge: Edge, from: string | null) => GraphNode | null;

type QueueItem = { edge: Edge; from: string | null; via: string; dev: boolean; direct: boolean };

/** The dependency graph of a workspace member, walked from the member's own dependencies. */
export class DependencyGraph {
  private readonly out = new Map<string, MemberPackage>();
  /** Key of a package → whether production code reaches it. */
  private readonly seen = new Map<string, boolean>();

  private constructor(private readonly resolve: Resolver) {}

  /** Breadth-first walk: the packages reached, with an exact version. */
  static walk(roots: Edge[], resolve: Resolver): MemberPackage[] {
    const graph = new DependencyGraph(resolve);
    const queue: QueueItem[] = roots.map((edge) => ({ edge, from: null, via: edge.name, dev: edge.dev, direct: true }));

    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      queue.push(...graph.visit(item));
    }

    return [...graph.out.values()].filter((p) => Versions.isVersion(p.version));
  }

  /** The member's own dependencies, then optional and dev ones; a name declared twice counts once. */
  static rootEdges(pkg: PackageJson, refs?: (name: string, range: string) => string): Edge[] {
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

  /** Records the package of an item; the items of its dependencies when it was not reached this way before. */
  private visit(item: QueueItem): QueueItem[] {
    const node = this.resolve(item.edge, item.from);

    if (!node) {
      return [];
    }

    const before = this.seen.get(node.key);

    if (before === true || (before === false && item.dev)) {
      return [];
    }

    this.seen.set(node.key, !item.dev);
    this.record(node, item);

    return node.deps.map((dep) => ({ edge: dep, from: node.key, via: item.via, dev: item.dev, direct: false }));
  }

  private record(node: GraphNode, item: QueueItem): void {
    const id = `${node.name}@${node.version}`;
    const existing = this.out.get(id);

    if (!existing) {
      this.out.set(id, {
        name: node.name,
        version: node.version,
        direct: item.direct,
        dev: item.dev,
        via: item.via,
        ...(node.resolved && { resolved: node.resolved }),
      });

      return;
    }

    if (!item.dev) {
      existing.dev = false;
    }

    if (item.direct) {
      existing.direct = true;
    }
  }
}
