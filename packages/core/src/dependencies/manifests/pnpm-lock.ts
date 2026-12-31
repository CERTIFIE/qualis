import type { LockedPackage } from "../locked-package.js";
import { LockText } from "../lock-text.js";
import { Registries } from "../registries.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";

/** pnpm-lock.yaml, lockfile versions 5 to 9: the keys of the `packages` section and their fields. */
export class PnpmLock {
  static parse(text: string, manifest: string): LockedPackage[] {
    const out: LockedPackage[] = [];
    let inPackages = false;
    let current: LockedPackage | null = null;

    for (const [i, raw] of text.split(/\r?\n/).entries()) {
      if (/^\S/.test(raw)) {
        inPackages = /^packages:\s*$/.test(raw);
        current = null;
        continue;
      }

      const key = inPackages ? /^ {2}(\S.*):\s*$/.exec(raw)?.[1] : undefined;

      if (key !== undefined) {
        const id = PnpmLock.packageId(key);

        current = id ? { ecosystem: "npm", ...id, manifest, line: i + 1 } : null;

        if (current) {
          out.push(current);
        }
      } else if (inPackages && current) {
        PnpmLock.readField(raw, current);
      }
    }

    return LockedPackages.unique(out);
  }

  /** The name and version of a package key: v5 `/name/version` or `/@scope/name/version_peer`, v6+ `name@version`. */
  private static packageId(key: string): { name: string; version: string } | null {
    // The peer dependency suffix (v6+) is not part of the version.
    const id = LockText.beforeFirst(LockText.withoutQuotes(key).replace(/^\//, ""), "(");
    const v5 = /^((?:@[^/@]+\/)?[^/@]+)\/(\d[^/_]*)(?:_.+)?$/.exec(id);
    const at = id.lastIndexOf("@");
    let name: string;
    let version: string;

    if (v5?.[1] && v5[2]) {
      name = v5[1];
      version = v5[2];
    } else if (at > 0) {
      name = id.slice(0, at);
      version = id.slice(at + 1);
    } else {
      return null;
    }

    return Versions.isVersion(version) && !name.includes(":") ? { name, version } : null;
  }

  /** The fields of a package that matter: the tarball of a private registry, and whether it is dev only. */
  private static readField(raw: string, current: LockedPackage): void {
    const registry = Registries.privateRegistry(/^ {4}resolution:.*\btarball:\s*['"]?([^,}'"\s]+)/.exec(raw)?.[1]);

    if (registry) {
      current.registry = registry;
    }

    if (/^ {4}dev:\s*true\s*$/.test(raw)) {
      current.dev = true;
    } else if (/^ {4}dev:\s*false\s*$/.test(raw)) {
      current.dev = false;
    }
  }
}
