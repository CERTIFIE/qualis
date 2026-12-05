// Packages of a workspace member in a yarn.lock.
import { walk, rootEdges } from "./workspace-graph.js";
import type { PackageJson, MemberPackage } from "./workspace-graph.js";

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
