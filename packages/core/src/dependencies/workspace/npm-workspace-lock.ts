import { DependencyGraph, type GraphNode } from "./dependency-graph.js";
import type { MemberPackage } from "./member-package.js";
import type { PackageJson } from "./package-json.js";

type NpmEntry = {
  name?: string;
  version?: string;
  link?: boolean;
  resolved?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/** The packages of a workspace member in an npm lockfile (versions 2 and 3, keyed by `node_modules` paths). */
export class NpmWorkspaceLock {
  private constructor(private readonly packages: Record<string, NpmEntry>) {}

  /** The member's packages; null when the lockfile does not list the member. */
  static members(text: string, member: string, pkg: PackageJson): MemberPackage[] | null {
    const packages = (JSON.parse(text) as { packages?: Record<string, NpmEntry> }).packages;
    const memberEntry = packages?.[member];

    if (!packages || !memberEntry) {
      return null;
    }

    const lock = new NpmWorkspaceLock(packages);
    const roots = DependencyGraph.rootEdges({
      dependencies: memberEntry.dependencies ?? pkg.dependencies,
      optionalDependencies: memberEntry.optionalDependencies ?? pkg.optionalDependencies,
      devDependencies: memberEntry.devDependencies ?? pkg.devDependencies,
    });

    return DependencyGraph.walk(roots, (edge, from) => lock.resolve(edge.name, from ?? member));
  }

  /** The parent folder in Node's resolution: out of the enclosing `node_modules`, else one folder up. */
  private static up(dir: string): string {
    const nested = /^(.*?)\/?node_modules\/(?:@[^/]+\/)?[^/]+$/.exec(dir);

    if (nested) {
      return nested[1] ?? "";
    }

    const slash = dir.lastIndexOf("/");

    return slash >= 0 ? dir.slice(0, slash) : "";
  }

  private static dependencies(entry: NpmEntry) {
    return DependencyGraph.rootEdges({
      dependencies: entry.dependencies,
      optionalDependencies: entry.optionalDependencies,
    });
  }

  private resolve(name: string, from: string): GraphNode | null {
    const key = this.locate(name, from);
    const entry = key === null ? undefined : this.packages[key];

    if (key === null || entry === undefined) {
      return null;
    }

    if (entry.link && entry.resolved !== undefined) {
      // A workspace package: its code ships with the member, so its dependencies count.
      const target = this.packages[entry.resolved] ?? {};

      return { key: entry.resolved, name, version: "", deps: NpmWorkspaceLock.dependencies(target) };
    }

    if (!entry.version || /^(file:|git)/.test(entry.resolved ?? "")) {
      return null;
    }

    return {
      key,
      name: entry.name ?? name,
      version: entry.version,
      deps: NpmWorkspaceLock.dependencies(entry),
      ...(entry.resolved && { resolved: entry.resolved }),
    };
  }

  /** Node resolution: `<from>/node_modules/<name>`, then the same in every parent folder. */
  private locate(name: string, from: string): string | null {
    for (let dir = from; ; dir = NpmWorkspaceLock.up(dir)) {
      const key = dir ? `${dir}/node_modules/${name}` : `node_modules/${name}`;

      if (this.packages[key]) {
        return key;
      }

      if (!dir) {
        return null;
      }
    }
  }
}
