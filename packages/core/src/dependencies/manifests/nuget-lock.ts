import type { LockedPackage } from "../locked-package.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";
import { TextLines } from "./text-lines.js";

type NugetLockFile = { dependencies?: Record<string, Record<string, { type?: string; resolved?: string }>> };

/** packages.lock.json, the NuGet lockfile: the packages of each target framework. */
export class NugetLock {
  static parse(text: string, manifest: string): LockedPackage[] {
    const lock = JSON.parse(text) as NugetLockFile;
    const out: LockedPackage[] = [];

    for (const [framework, deps] of Object.entries(lock.dependencies ?? {})) {
      const from = Math.max(0, text.indexOf(JSON.stringify(framework)));

      for (const [name, entry] of Object.entries(deps)) {
        if (entry.type === "Project" || !entry.resolved || !Versions.isVersion(entry.resolved)) {
          continue;
        }

        out.push({
          ecosystem: "NuGet",
          name,
          version: entry.resolved,
          manifest,
          line: TextLines.lineOf(text, JSON.stringify(name) + ":", from),
          direct: entry.type === "Direct",
        });
      }
    }

    return LockedPackages.unique(out);
  }
}
