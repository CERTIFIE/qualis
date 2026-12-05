// Packages of a workspace member in a pnpm-lock.yaml.
import path from "node:path";
import { walk } from "./workspace-graph.js";
import type { MemberPackage, Edge } from "./workspace-graph.js";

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
