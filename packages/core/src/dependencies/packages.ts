// Distinct package versions of a project, with the manifests where each one appears.
import picomatch from "picomatch";
import { compareStrings } from "../paths.js";
import type { DependencyNote, DependencyOptions } from "./check-model.js";
import type { LockedPackage, ManifestScan } from "./lockfiles.js";
import { packageKey } from "./sources.js";

export interface PackageEntry {
  pkg: LockedPackage;
  locations: { path: string; line: number }[];
}

export interface CollectedPackages {
  /** Entries by package key (`ecosystem:name@version`). */
  byKey: Map<string, PackageEntry>;
  packages: LockedPackage[];
}

const preview = (names: string[]) => `${names.slice(0, 10).join(", ")}${names.length > 10 ? ", …" : ""}`;

/** Merges the packages of every manifest, leaving out the excluded and the private ones (with a note for each group). */
export function collectPackages(scan: ManifestScan, options: DependencyOptions, notes: DependencyNote[]): CollectedPackages {
  const isExcluded = options.exclude.length > 0 ? picomatch(options.exclude, { nocase: true }) : () => false;
  const byKey = new Map<string, PackageEntry>();
  const excluded = new Set<string>();
  const privatePackages = new Map<string, Set<string>>();

  for (const m of scan.manifests) {
    for (const p of m.packages) {
      if (isExcluded(p.name)) {
        excluded.add(p.name);
        continue;
      }

      if (p.registry && options.privatePackages !== "check") {
        privatePackages.set(p.registry, (privatePackages.get(p.registry) ?? new Set()).add(p.name));
        continue;
      }

      addPackage(byKey, p);
    }
  }

  if (excluded.size > 0) {
    notes.push({ level: "info", message: `${excluded.size} package(s) excluded by dependencies.exclude were not checked: ${preview([...excluded].sort(compareStrings))}` });
  }

  for (const [host, names] of privatePackages) {
    const list = [...names].sort(compareStrings);

    notes.push({
      level: "info",
      message:
        `${list.length} package(s) from the private registry ${host} were not sent to the advisory databases and are not checked: ` +
        `${preview(list)}. Set dependencies.privatePackages to "check" to check them anyway`,
    });
  }

  return { byKey, packages: [...byKey.values()].map((e) => e.pkg) };
}

function addPackage(byKey: Map<string, PackageEntry>, p: LockedPackage): void {
  const key = packageKey(p);
  const entry = byKey.get(key);

  if (!entry) {
    byKey.set(key, { pkg: { ...p }, locations: [{ path: p.manifest, line: p.line }] });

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
