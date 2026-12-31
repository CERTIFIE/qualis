import type { LockedPackage } from "../locked-package.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";
import { MsbuildXml } from "./msbuild-xml.js";
import { TextLines } from "./text-lines.js";

/** A .NET project file (`.csproj`, `.fsproj`, `.vbproj`): the versions its package references ask for. */
export class ProjectFile {
  /** Central package management versions (`Directory.Packages.props`), by lower-case package name. */
  static centralVersions(text: string): Map<string, string> {
    const versions = new Map<string, string>();

    for (const item of MsbuildXml.items(MsbuildXml.parse(text), "PackageVersion")) {
      const name = MsbuildXml.attr(item, "Include");
      const version = MsbuildXml.attr(item, "Version");

      if (name && version) {
        versions.set(name.toLowerCase(), version);
      }
    }

    return versions;
  }

  /** The direct dependencies with an exact version, and the references whose version is a range or missing. */
  static parse(
    text: string,
    manifest: string,
    central: Map<string, string>,
  ): { packages: LockedPackage[]; unresolved: string[] } {
    const packages: LockedPackage[] = [];
    const unresolved: string[] = [];

    for (const item of MsbuildXml.items(MsbuildXml.parse(text), "PackageReference")) {
      const name = MsbuildXml.attr(item, "Include");

      if (!name) {
        continue;
      }

      const version =
        MsbuildXml.attr(item, "VersionOverride") ?? MsbuildXml.attr(item, "Version") ?? central.get(name.toLowerCase());
      // `[1.2.3]` pins an exact version; ranges and floating versions do not say which version is used.
      const exact = version?.replace(/^\[([^,\]]+)\]$/, "$1");

      if (!exact || !Versions.isVersion(exact)) {
        unresolved.push(version ? `${name} ${version}` : name);
        continue;
      }

      packages.push({
        ecosystem: "NuGet",
        name,
        version: exact,
        manifest,
        line: TextLines.lineOf(text, `"${name}"`),
        direct: true,
      });
    }

    return { packages: LockedPackages.unique(packages), unresolved };
  }
}
