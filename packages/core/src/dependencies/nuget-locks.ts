// Parsers of the NuGet lockfiles, project.assets.json, project files and packages.config.
import { XMLParser } from "fast-xml-parser";
import { isVersion } from "./versions.js";
import { lineOf, unique } from "./lock-model.js";
import type { LockedPackage } from "./lock-model.js";

export function parseNugetLock(text: string, manifest: string): LockedPackage[] {
  const lock = JSON.parse(text) as { dependencies?: Record<string, Record<string, { type?: string; resolved?: string }>> };
  const out: LockedPackage[] = [];

  for (const [framework, deps] of Object.entries(lock.dependencies ?? {})) {
    const from = text.indexOf(JSON.stringify(framework));

    for (const [name, entry] of Object.entries(deps)) {
      if (entry.type === "Project" || !entry.resolved || !isVersion(entry.resolved)) {
        continue;
      }

      out.push({ ecosystem: "NuGet", name, version: entry.resolved, manifest, line: lineOf(text, JSON.stringify(name) + ":", Math.max(0, from)), direct: entry.type === "Direct" });
    }
  }

  return unique(out);
}

/** `obj/project.assets.json` written by `dotnet restore`: every package, transitive ones included. */
export function parseProjectAssets(text: string): { projectPath: string | null; packages: Omit<LockedPackage, "manifest" | "line">[] } {
  const assets = JSON.parse(text) as {
    libraries?: Record<string, { type?: string }>;
    project?: { restore?: { projectPath?: string }; frameworks?: Record<string, { dependencies?: Record<string, unknown> }> };
  };
  const direct = new Set<string>();

  for (const fw of Object.values(assets.project?.frameworks ?? {})) {
    for (const name of Object.keys(fw.dependencies ?? {})) {
      direct.add(name.toLowerCase());
    }
  }

  const packages: Omit<LockedPackage, "manifest" | "line">[] = [];

  for (const [key, lib] of Object.entries(assets.libraries ?? {})) {
    if (lib.type !== "package") {
      continue;
    }

    const slash = key.lastIndexOf("/");
    const name = key.slice(0, slash);
    const version = key.slice(slash + 1);

    if (!isVersion(version)) {
      continue;
    }

    packages.push({ ecosystem: "NuGet", name, version, direct: direct.has(name.toLowerCase()) });
  }

  return { projectPath: assets.project?.restore?.projectPath ?? null, packages };
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", isArray: (name) => ["ItemGroup", "PackageReference", "PackageVersion", "package"].includes(name) });

type XmlItem = Record<string, unknown>;

const attr = (item: XmlItem, name: string): string | undefined => {
  const v = item[`@${name}`] ?? item[name];

  return typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : undefined;
};

const itemsOf = (doc: unknown, element: string): XmlItem[] => {
  const project = (doc as { Project?: { ItemGroup?: XmlItem[] } }).Project;

  return (project?.ItemGroup ?? []).flatMap((g) => (g[element] as XmlItem[] | undefined) ?? []);
};

/** Central package management versions (`Directory.Packages.props`). */
export function parsePackageVersions(text: string): Map<string, string> {
  const versions = new Map<string, string>();

  for (const item of itemsOf(xml.parse(text), "PackageVersion")) {
    const name = attr(item, "Include");
    const version = attr(item, "Version");

    if (name && version) {
      versions.set(name.toLowerCase(), version);
    }
  }

  return versions;
}

/** Package references of a project file: the versions it asks for (direct dependencies only). */
export function parseProjectFile(text: string, manifest: string, central: Map<string, string>): { packages: LockedPackage[]; unresolved: string[] } {
  const packages: LockedPackage[] = [];
  const unresolved: string[] = [];

  for (const item of itemsOf(xml.parse(text), "PackageReference")) {
    const name = attr(item, "Include");

    if (!name) {
      continue;
    }

    const version = attr(item, "VersionOverride") ?? attr(item, "Version") ?? central.get(name.toLowerCase());
    // `[1.2.3]` pins an exact version; ranges and floating versions do not say which version is used.
    const exact = version?.replace(/^\[([^,\]]+)\]$/, "$1");

    if (!exact || !isVersion(exact)) {
      unresolved.push(`${name}${version ? ` ${version}` : ""}`);
      continue;
    }

    packages.push({ ecosystem: "NuGet", name, version: exact, manifest, line: lineOf(text, `"${name}"`), direct: true });
  }

  return { packages: unique(packages), unresolved };
}

/** Legacy `packages.config`. */
export function parsePackagesConfig(text: string, manifest: string): LockedPackage[] {
  const doc = xml.parse(text) as { packages?: { package?: XmlItem[] } };
  const out: LockedPackage[] = [];

  for (const item of doc.packages?.package ?? []) {
    const name = attr(item, "id");
    const version = attr(item, "version");

    if (!name || !version || !isVersion(version)) {
      continue;
    }

    out.push({ ecosystem: "NuGet", name, version, manifest, line: lineOf(text, `"${name}"`), direct: true, ...(attr(item, "developmentDependency") === "true" && { dev: true }) });
  }

  return unique(out);
}
