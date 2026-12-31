import type { LockedPackage } from "../locked-package.js";

/** What every manifest reader does with the packages it finds. */
export class LockedPackages {
  /** Keeps the first occurrence of each name@version (names compared without case). */
  static unique(packages: LockedPackage[]): LockedPackage[] {
    const seen = new Map<string, LockedPackage>();

    for (const p of packages) {
      const key = `${p.name.toLowerCase()}@${p.version}`;
      const existing = seen.get(key);

      if (!existing) {
        seen.set(key, p);
        continue;
      }

      // The same version needed directly and transitively, or by production and dev code.
      if (p.direct) {
        existing.direct = true;
      }

      if (p.dev === false) {
        existing.dev = false;
      }
    }

    return [...seen.values()];
  }
}
