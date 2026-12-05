// Packages of a workspace member in a package-lock.json.
import { walk, rootEdges } from "./workspace-graph.js";
import type { PackageJson, MemberPackage } from "./workspace-graph.js";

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
