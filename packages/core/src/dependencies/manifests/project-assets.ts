import type { LockedPackage } from "../locked-package.js";
import { Versions } from "../versions.js";

/** A package of project.assets.json, before its manifest and line are known. */
export type AssetsPackage = Omit<LockedPackage, "manifest" | "line">;

type ProjectAssetsFile = {
  libraries?: Record<string, { type?: string }>;
  project?: {
    restore?: { projectPath?: string };
    frameworks?: Record<string, { dependencies?: Record<string, unknown> }>;
  };
};

/** `obj/project.assets.json`, written by `dotnet restore`: every package, transitive ones included. */
export class ProjectAssets {
  /** The packages, and the path of the project they were restored for (null when the file does not say). */
  static parse(text: string): { projectPath: string | null; packages: AssetsPackage[] } {
    const assets = JSON.parse(text) as ProjectAssetsFile;
    const direct = new Set(
      Object.values(assets.project?.frameworks ?? {}).flatMap((fw) =>
        Object.keys(fw.dependencies ?? {}).map((name) => name.toLowerCase()),
      ),
    );
    const packages: AssetsPackage[] = [];

    for (const [key, lib] of Object.entries(assets.libraries ?? {})) {
      const slash = key.lastIndexOf("/");
      const name = key.slice(0, slash);
      const version = key.slice(slash + 1);

      if (lib.type === "package" && Versions.isVersion(version)) {
        packages.push({ ecosystem: "NuGet", name, version, direct: direct.has(name.toLowerCase()) });
      }
    }

    return { projectPath: assets.project?.restore?.projectPath ?? null, packages };
  }
}
