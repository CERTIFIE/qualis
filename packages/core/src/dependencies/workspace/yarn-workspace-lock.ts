import { LockText } from "../lock-text.js";
import { DependencyGraph, type GraphNode, type Edge } from "./dependency-graph.js";
import type { MemberPackage } from "./member-package.js";
import type { PackageJson } from "./package-json.js";

type YarnEntry = {
  version: string;
  resolved?: string;
  dependencies: Record<string, string>;
};

/** The packages of a workspace member in yarn.lock (classic and Berry), from the member's package.json. */
export class YarnWorkspaceLock {
  private readonly byDescriptor = new Map<string, YarnEntry>();
  private current: YarnEntry | null = null;
  private inDependencies = false;

  private constructor(text: string) {
    for (const raw of text.split(/\r?\n/)) {
      if (raw.trim() && !raw.startsWith("#")) {
        this.readLine(raw);
      }
    }
  }

  static members(text: string, pkg: PackageJson): MemberPackage[] {
    const lock = new YarnWorkspaceLock(text);

    return DependencyGraph.walk(DependencyGraph.rootEdges(pkg), (edge) => lock.resolve(edge));
  }

  /** A line of the lockfile: an entry's descriptors (`"a@^1", a@^1.2:`), its fields or its dependencies. */
  private readLine(raw: string): void {
    if (/^\S/.test(raw)) {
      this.inDependencies = false;
      this.current = { version: "", dependencies: {} };

      for (const d of raw.replace(/:\s*$/, "").split(",")) {
        this.byDescriptor.set(d.trim().replace(/^"|"$/g, ""), this.current);
      }

      return;
    }

    const indent = raw.length - raw.trimStart().length;

    if (this.current && indent === 2) {
      this.readField(raw.trim(), this.current);
    } else if (this.current && indent === 4 && this.inDependencies) {
      const d = LockText.yarnDependency(raw.trim());

      if (d) {
        this.current.dependencies[d.name] = d.range;
      }
    }
  }

  private readField(line: string, entry: YarnEntry): void {
    this.inDependencies = /^(dependencies|optionalDependencies):?$/.test(line);

    const version = /^version:?\s+"?([^"\s]+)"?$/.exec(line)?.[1];
    const resolved = /^resolved:?\s+"?([^"\s#]+)/.exec(line)?.[1];

    if (version) {
      entry.version = version;
    }

    if (resolved) {
      entry.resolved = resolved;
    }
  }

  private lookup(name: string, range: string): YarnEntry | undefined {
    return (
      this.byDescriptor.get(`${name}@${range}`) ??
      this.byDescriptor.get(`${name}@npm:${range}`) ??
      (range.startsWith("npm:") ? this.byDescriptor.get(`${name}@${range.slice(4)}`) : undefined)
    );
  }

  private resolve(edge: Edge): GraphNode | null {
    const entry = this.lookup(edge.name, edge.ref);

    if (!entry || /^(workspace|file|link|portal):/.test(edge.ref)) {
      return null;
    }

    return {
      key: `${edge.name}@${entry.version}`,
      name: LockText.npmAlias(edge.ref)?.name ?? edge.name,
      version: entry.version,
      deps: Object.entries(entry.dependencies).map(([name, ref]) => ({ name, ref, dev: false })),
      ...(entry.resolved && { resolved: entry.resolved }),
    };
  }
}
