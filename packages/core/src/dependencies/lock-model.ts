// Locked packages, manifests and registries: the model shared by the lockfile parsers.
/** Package ecosystems, named as OSV names them. */
export type Ecosystem = "npm" | "NuGet";

/** A package at an exact version, as a manifest of the project declares or locks it. */
export interface LockedPackage {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  /** Manifest the version was read from, relative to the project root. */
  manifest: string;
  /** Line of the package in the manifest (1 when unknown). */
  line: number;
  /** True for a dependency the project declares itself, false for a transitive one; absent when unknown. */
  direct?: boolean;
  /** True for a development-only dependency; absent when unknown. */
  dev?: boolean;
  /** Host of the registry the package comes from, when it is not a public one: a private package. */
  registry?: string;
}

/** Registries whose packages are public: their names may be sent to the advisory databases. */
const PUBLIC_REGISTRIES = new Set(["registry.npmjs.org", "registry.yarnpkg.com", "registry.npmjs.com"]);

/** The host of a registry URL when it is not a public registry, otherwise undefined. */
export function privateRegistry(url: string | undefined): string | undefined {
  if (!url || !/^https?:\/\//i.test(url)) {
    return undefined;
  }

  try {
    const host = new URL(url).hostname.toLowerCase();

    return PUBLIC_REGISTRIES.has(host) ? undefined : host;
  } catch {
    return undefined;
  }
}

export interface ManifestRead {
  path: string;
  ecosystem: Ecosystem;
  kind: string;
  packages: LockedPackage[];
}

export interface ManifestScan {
  manifests: ManifestRead[];
  /** Things the user must know: manifests that cannot be read, versions that cannot be determined. */
  notes: { level: "warning" | "info"; message: string; path?: string }[];
}

/** Line number (1-based) of the first occurrence of `needle`, 1 when absent. */
export function lineOf(text: string, needle: string, from = 0): number {
  const at = text.indexOf(needle, from);

  if (at < 0) {
    return 1;
  }

  let line = 1;

  for (let i = 0; i < at; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
    }
  }

  return line;
}

/** Line numbers of many needles in one pass over the text. */
export function lineIndex(text: string): (offset: number) => number {
  const starts = [0];

  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }

  return (offset: number) => {
    let lo = 0;
    let hi = starts.length - 1;

    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;

      if (starts[mid]! <= offset) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }

    return lo + 1;
  };
}

/** Keeps the first occurrence of each name@version. */
export function unique(packages: LockedPackage[]): LockedPackage[] {
  const seen = new Map<string, LockedPackage>();

  for (const p of packages) {
    const key = `${p.name.toLowerCase()}@${p.version}`;
    const existing = seen.get(key);

    if (!existing) {
      seen.set(key, p);
    } else {
      // The same version needed directly and transitively, or by production and dev code.
      if (p.direct) {
        existing.direct = true;
      }

      if (p.dev === false) {
        existing.dev = false;
      }
    }
  }

  return [...seen.values()];
}
