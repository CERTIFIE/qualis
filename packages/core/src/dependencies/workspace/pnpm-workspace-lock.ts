import path from "node:path";
import { LockText } from "../lock-text.js";
import { BlockYaml, type YamlMap } from "./block-yaml.js";
import { DependencyGraph, type Edge, type GraphNode } from "./dependency-graph.js";
import type { MemberPackage } from "./member-package.js";

/** The packages of a workspace member in pnpm-lock.yaml: its importer, then `snapshots` and `packages`. */
export class PnpmWorkspaceLock {
  private static readonly IMPORTER = "importer:";

  private constructor(
    private readonly importers: YamlMap,
    private readonly snapshots: YamlMap,
    private readonly packages: YamlMap,
    private readonly member: string,
  ) {}

  /** The member's packages; null when the lockfile has no importer for the member. */
  static members(text: string, member: string): MemberPackage[] | null {
    const doc = BlockYaml.parse(text);
    const importers = BlockYaml.map(doc["importers"]);
    const importer = importers[member === "" ? "." : member];

    if (!importer || typeof importer !== "object") {
      return null;
    }

    const lock = new PnpmWorkspaceLock(
      importers,
      BlockYaml.map(doc["snapshots"]),
      BlockYaml.map(doc["packages"]),
      member,
    );

    return DependencyGraph.walk(PnpmWorkspaceLock.edges(importer, true), (edge, from) => lock.resolve(edge, from));
  }

  /** The version a dependency entry names: the value itself, or its `version` key. */
  private static versionOf(value: YamlMap | string): string {
    if (typeof value === "string") {
      return value;
    }

    const version = value["version"];

    return typeof version === "string" ? version : "";
  }

  private static edges(node: YamlMap, devToo: boolean): Edge[] {
    const sections: Array<[string, boolean]> = [
      ["dependencies", false],
      ["optionalDependencies", false],
    ];

    if (devToo) {
      sections.push(["devDependencies", true]);
    }

    return sections.flatMap(([section, dev]) =>
      Object.entries(BlockYaml.map(node[section])).map(([name, v]) => ({
        name,
        ref: PnpmWorkspaceLock.versionOf(v),
        dev,
      })),
    );
  }

  private resolve(edge: Edge, from: string | null): GraphNode | null {
    if (edge.ref.startsWith("link:")) {
      return this.linked(edge, from);
    }

    // Alias (`/name@1.0.0` or `name@1.0.0`) or plain version, with peer suffix.
    const alias = /^\/?((?:@[^/@]+\/)?[^/@(]+)@(.+)$/.exec(edge.ref);
    const name = alias?.[1] ?? edge.name;
    const full = alias?.[2] ?? edge.ref;
    const version = LockText.beforeFirst(LockText.beforeFirst(full, "("), "_");
    const candidates = [`${name}@${full}`, `/${name}@${full}`, `/${name}/${full}`];
    const key = candidates.find((k) => k in this.snapshots) ?? candidates.find((k) => k in this.packages);
    const node = key ? BlockYaml.map(this.snapshots[key] ?? this.packages[key]) : {};
    const tarball = this.tarball(name, version, key);

    return {
      key: key ?? `${name}@${full}`,
      name,
      version,
      deps: PnpmWorkspaceLock.edges(node, false),
      ...(tarball && { resolved: tarball }),
    };
  }

  /** Another workspace package (`link:`): its own dependencies are followed. */
  private linked(edge: Edge, from: string | null): GraphNode | null {
    const base = from?.startsWith(PnpmWorkspaceLock.IMPORTER)
      ? from.slice(PnpmWorkspaceLock.IMPORTER.length)
      : this.member;
    const target = path.posix.normalize(path.posix.join(base, edge.ref.slice("link:".length)));
    const other = this.importers[target];

    if (!other || typeof other !== "object") {
      return null;
    }

    return {
      key: `${PnpmWorkspaceLock.IMPORTER}${target}`,
      name: edge.name,
      version: "",
      deps: PnpmWorkspaceLock.edges(other, false),
    };
  }

  /** The tarball URL of a package's resolution, in `packages` without the peer suffix (a non-default registry's). */
  private tarball(name: string, version: string, key: string | undefined): string | undefined {
    const meta =
      [`${name}@${version}`, `/${name}@${version}`, `/${name}/${version}`]
        .map((k) => this.packages[k])
        .find((v) => v !== undefined) ?? (key ? this.packages[key] : undefined);
    const resolution = typeof meta === "object" && typeof meta["resolution"] === "string" ? meta["resolution"] : "";

    return /\btarball:\s*['"]?([^,}'"\s]+)/.exec(resolution)?.[1];
  }
}
