import type { LockedPackage } from "../locked-package.js";
import { LockText } from "../lock-text.js";
import { Registries } from "../registries.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";
import { TextLines } from "./text-lines.js";

type NpmPackageEntry = {
  name?: string;
  version?: string;
  link?: boolean;
  dev?: boolean;
  devOptional?: boolean;
  resolved?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

type NpmV1Entry = {
  version?: string;
  resolved?: string;
  dev?: boolean;
  requires?: Record<string, string>;
  dependencies?: Record<string, NpmV1Entry>;
};

type NpmLockFile = {
  lockfileVersion?: number;
  packages?: Record<string, NpmPackageEntry>;
  dependencies?: Record<string, NpmV1Entry>;
};

/** package-lock.json and npm-shrinkwrap.json: `packages` (versions 2 and 3) or a tree of `dependencies` (version 1). */
export class NpmLock {
  private static readonly NODE_MODULES = "node_modules/";

  private readonly out: LockedPackage[] = [];
  private readonly lines: TextLines;

  private constructor(
    private readonly text: string,
    private readonly manifest: string,
  ) {
    this.lines = new TextLines(text);
  }

  static parse(text: string, manifest: string): LockedPackage[] {
    const lock = JSON.parse(text) as NpmLockFile;
    const reader = new NpmLock(text, manifest);

    if (lock.packages) {
      reader.readPackages(lock.packages);
    } else {
      reader.readTree(lock.dependencies ?? {}, 0, 0);
    }

    return LockedPackages.unique(reader.out);
  }

  /** A published package: locally linked, git or file dependencies are not, and no advisory applies to them. */
  private static isPublished(version: string | undefined, resolved?: string): version is string {
    return (
      version !== undefined &&
      Versions.isVersion(version) &&
      (resolved === undefined || !/^(file:|git\+|git:|github:|link:)/.test(resolved))
    );
  }

  private readPackages(packages: Record<string, NpmPackageEntry>): void {
    const root = packages[""] ?? {};
    const direct = new Set([
      ...Object.keys(root.dependencies ?? {}),
      ...Object.keys(root.devDependencies ?? {}),
      ...Object.keys(root.optionalDependencies ?? {}),
    ]);

    for (const [key, entry] of Object.entries(packages)) {
      const at = key.lastIndexOf(NpmLock.NODE_MODULES);

      // The project itself, workspace members and links are not packages of a registry.
      if (key === "" || at < 0 || entry.link || !NpmLock.isPublished(entry.version, entry.resolved)) {
        continue;
      }

      const name = entry.name ?? key.slice(at + NpmLock.NODE_MODULES.length);
      const registry = Registries.privateRegistry(entry.resolved);

      this.out.push({
        ecosystem: "npm",
        name,
        version: entry.version,
        manifest: this.manifest,
        line: this.lines.at(Math.max(0, this.text.indexOf(JSON.stringify(key) + ":"))),
        direct: key === `${NpmLock.NODE_MODULES}${name}` && direct.has(name),
        dev: Boolean(entry.dev),
        ...(registry && { registry }),
      });
    }
  }

  /** Lockfile version 1: a tree of dependencies, each searched in the text after its parent. */
  private readTree(deps: Record<string, NpmV1Entry>, depth: number, from: number): void {
    for (const [key, entry] of Object.entries(deps)) {
      const offset = Math.max(0, this.text.indexOf(JSON.stringify(key) + ":", from));
      const alias = LockText.npmAlias(entry.version ?? "");
      const version = alias?.range ?? entry.version;

      if (NpmLock.isPublished(version)) {
        const registry = Registries.privateRegistry(entry.resolved);

        this.out.push({
          ecosystem: "npm",
          name: alias?.name ?? key,
          version,
          manifest: this.manifest,
          line: this.lines.at(offset),
          ...(depth > 0 && { direct: false }),
          dev: Boolean(entry.dev),
          ...(registry && { registry }),
        });
      }

      // Also below a package that is not published (git, file): what it brings is.
      if (entry.dependencies) {
        this.readTree(entry.dependencies, depth + 1, offset);
      }
    }
  }
}
