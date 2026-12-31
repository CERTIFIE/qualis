import picomatch from "picomatch";
import { Strings } from "../strings.js";
import type { DependencyNote } from "./dependency-note.js";
import type { DependencyOptions } from "./dependency-options.js";
import type { LockedPackage } from "./locked-package.js";
import type { ManifestRead } from "./manifests/index.js";
import { ShortList } from "./short-list.js";
import { PackageKeys } from "./sources/index.js";

/** Where a package version appears: a manifest and its line. */
export type PackageLocation = { path: string; line: number };

/** The distinct package versions of the manifests that are checked, and the manifests where each appears. */
export class PackageSet {
  readonly byKey = new Map<string, { pkg: LockedPackage; locations: PackageLocation[] }>();
  /** Packages that `dependencies.exclude` leaves out. */
  private readonly excluded = new Set<string>();
  /** Packages of private registries, by registry host: their names are not sent to the databases. */
  private readonly privatePackages = new Map<string, Set<string>>();

  private constructor() {}

  static of(manifests: ManifestRead[], options: DependencyOptions): PackageSet {
    const set = new PackageSet();
    const isExcluded = options.exclude.length > 0 ? picomatch(options.exclude, { nocase: true }) : () => false;

    for (const p of manifests.flatMap((m) => m.packages)) {
      if (isExcluded(p.name)) {
        set.excluded.add(p.name);
      } else if (p.registry && options.privatePackages !== "check") {
        set.privatePackages.set(p.registry, (set.privatePackages.get(p.registry) ?? new Set()).add(p.name));
      } else {
        set.add(p);
      }
    }

    return set;
  }

  get packages(): LockedPackage[] {
    return [...this.byKey.values()].map((e) => e.pkg);
  }

  /** How many packages, by name, are of private registries and not checked. */
  get privateCount(): number {
    return new Set([...this.privatePackages.values()].flatMap((names) => [...names])).size;
  }

  /** How many packages, by name, `dependencies.exclude` leaves out. */
  get excludedCount(): number {
    return this.excluded.size;
  }

  locations(key: string): PackageLocation[] {
    return this.byKey.get(key)?.locations ?? [];
  }

  /** What was left out, and why. */
  notes(): DependencyNote[] {
    const notes: DependencyNote[] = [];

    if (this.excluded.size > 0) {
      notes.push({
        level: "info",
        message: `${this.excluded.size} package(s) excluded by dependencies.exclude were not checked: ${ShortList.of(
          [...this.excluded].sort((a, b) => Strings.compare(a, b)),
          10,
        )}`,
      });
    }

    for (const [host, names] of this.privatePackages) {
      const list = [...names].sort((a, b) => Strings.compare(a, b));

      notes.push({
        level: "info",
        message:
          `${list.length} package(s) from the private registry ${host} were not sent to the advisory databases and are not checked: ` +
          `${ShortList.of(list, 10)}. Set dependencies.privatePackages to "check" to check them anyway`,
      });
    }

    return notes;
  }

  /** A package version once; directly or production when any of its occurrences is. */
  private add(p: LockedPackage): void {
    const key = PackageKeys.key(p);
    const entry = this.byKey.get(key);

    if (!entry) {
      this.byKey.set(key, { pkg: { ...p }, locations: [{ path: p.manifest, line: p.line }] });

      return;
    }

    entry.locations.push({ path: p.manifest, line: p.line });

    if (p.direct) {
      entry.pkg.direct = true;
    }

    if (p.dev === false) {
      entry.pkg.dev = false;
    }
  }
}
