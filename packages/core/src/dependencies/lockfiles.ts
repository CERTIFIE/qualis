import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import { isInside } from "../files.js";
import { compareStrings, toPosix } from "../paths.js";
import { findWorkspaceLock, memberPackages, toLockedPackages, type MemberPackage, type PackageJson } from "./workspace.js";
import { lineOf } from "./lock-model.js";
import type { Ecosystem, LockedPackage, ManifestRead, ManifestScan } from "./lock-model.js";
import { parseNpmLock, parsePnpmLock, parseYarnLock } from "./npm-locks.js";
import { parseNugetLock, parseProjectAssets, parsePackageVersions, parseProjectFile, parsePackagesConfig } from "./nuget-locks.js";
import { markPrivateRegistries } from "./registries.js";

export { parseRegistryConfig } from "./registries.js";
export { parseNugetLock, parseProjectAssets, parsePackageVersions, parseProjectFile, parsePackagesConfig } from "./nuget-locks.js";
export { parseNpmLock, parsePnpmLock, parseYarnLock } from "./npm-locks.js";
export { privateRegistry } from "./lock-model.js";
export type { Ecosystem, LockedPackage, ManifestRead, ManifestScan } from "./lock-model.js";

const MANIFEST_PATTERNS = [
  "**/package-lock.json",
  "**/npm-shrinkwrap.json",
  "**/pnpm-lock.yaml",
  "**/yarn.lock",
  "**/package.json",
  "**/packages.lock.json",
  "**/obj/project.assets.json",
  "**/*.csproj",
  "**/*.fsproj",
  "**/*.vbproj",
  "**/packages.config",
  "**/Directory.Packages.props",
];

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/**
 * Finds and reads the dependency manifests of a project. For each folder the most precise source wins:
 * a lockfile over the versions a project file asks for. Nothing is left out silently: every manifest that
 * cannot be read, and every package whose version cannot be determined, is a note.
 */
/**
 * Folders whose manifests are not the project's dependencies: test fixtures, examples, samples and documentation.
 * Their lockfiles describe what a test or an example installs, not what the project ships.
 */
export const DEFAULT_SKIPPED_MANIFEST_PATHS = [
  "**/test/**",
  "**/tests/**",
  "**/__tests__/**",
  "**/fixtures/**",
  "**/__fixtures__/**",
  "**/testdata/**",
  "**/example/**",
  "**/examples/**",
  "**/sample/**",
  "**/samples/**",
  "**/docs/**",
];

export async function scanManifests(baseDir: string, exclude: string[], skipPaths: string[] = DEFAULT_SKIPPED_MANIFEST_PATHS): Promise<ManifestScan> {
  const found = (
    await fg(MANIFEST_PATTERNS, {
      cwd: baseDir,
      dot: true,
      // Links are listed too, so that one leading outside the project is reported below.
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**", "**/.git/**", "**/.qualis/**", "**/bin/**", ...exclude],
    })
  )
    .filter((f) => !f.endsWith("/"))
    .map(toPosix)
    .sort(compareStrings);
  const notes: ManifestScan["notes"] = [];
  const manifests: ManifestRead[] = [];

  if (skipPaths.length > 0) {
    const skipped = picomatch(skipPaths, { dot: true });
    const kept = found.filter((f) => !skipped(f));
    const left = found.filter((f) => skipped(f) && path.posix.basename(f) !== "package.json");

    if (left.length > 0) {
      notes.push({
        level: "info",
        message:
          `${left.length} manifest(s) in test, fixture, example or documentation folders are not the project's dependencies and were not checked: ` +
          `${left.slice(0, 5).join(", ")}${left.length > 5 ? ", …" : ""} (dependencies.skipPaths)`,
      });
    }

    found.splice(0, found.length, ...kept);
  }

  // A manifest that is a link to a file outside the project is not read (untrusted repositories).
  const realBase = await realpath(baseDir);
  const inside: string[] = [];

  for (const f of found) {
    if (await isInside(realBase, path.join(baseDir, f))) {
      inside.push(f);
    } else {
      notes.push({ level: "warning", message: `${f} is a symbolic link to a path outside the project: not read, its dependencies are not checked`, path: f });
    }
  }

  found.splice(0, found.length, ...inside);
  const read = async (rel: string) => readFile(path.join(baseDir, rel), "utf8").then((t) => t.replace(/^﻿/, ""));
  const dirOf = (rel: string) => path.posix.dirname(rel);
  const byDir = new Map<string, Set<string>>();

  for (const f of found) {
    const dir = dirOf(f);

    byDir.set(dir, (byDir.get(dir) ?? new Set()).add(path.posix.basename(f)));
  }

  const attempt = async (rel: string, ecosystem: Ecosystem, kind: string, parse: (text: string) => LockedPackage[]) => {
    try {
      manifests.push({ path: rel, ecosystem, kind, packages: parse(await read(rel)) });
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${kind} ${rel}, its dependencies are not checked: ${(error as Error).message}`, path: rel });
    }
  };

  // npm: one lockfile per folder; a package.json without one is reported.
  for (const [dir, names] of byDir) {
    const lock = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"].find((n) => names.has(n));
    const rel = (n: string) => (dir === "." ? n : `${dir}/${n}`);

    if (lock === "pnpm-lock.yaml") {
      await attempt(rel(lock), "npm", "pnpm lockfile", (t) => parsePnpmLock(t, rel(lock)));
    } else if (lock === "yarn.lock") {
      await attempt(rel(lock), "npm", "yarn lockfile", (t) => parseYarnLock(t, rel(lock)));
    } else if (lock) {
      await attempt(rel(lock), "npm", "npm lockfile", (t) => parseNpmLock(t, rel(lock)));
    } else if (names.has("package.json")) {
      const pkg = rel("package.json");

      try {
        const text = await read(pkg);
        const json = JSON.parse(text) as PackageJson;
        const count = Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.optionalDependencies }).length;

        if (count > 0 && !(await coveredByAncestorLock(dir, byDir, read))) {
          // A workspace member: the lockfile is in the workspace root, above the project.
          const workspace = findWorkspaceLock(path.join(baseDir, dir));
          const lockName = workspace ? toPosix(path.relative(baseDir, workspace.file)) : "";
          let members: MemberPackage[] | null = null;

          if (workspace) {
            try {
              members = memberPackages(workspace.file, (await readFile(workspace.file, "utf8")).replace(/^\uFEFF/, ""), workspace.member, json);

              if (!members) {
                notes.push({ level: "warning", message: `${pkg}: the workspace lockfile ${lockName} does not list this folder (${workspace.member}) as a workspace member, so its dependencies are not checked; run the package manager's install in the workspace root`, path: pkg });
              }
            } catch (error) {
              notes.push({ level: "warning", message: `Cannot read the workspace lockfile ${lockName} of ${pkg}, its dependencies are not checked: ${(error as Error).message}`, path: pkg });
            }
          }

          if (members) {
            manifests.push({ path: pkg, ecosystem: "npm", kind: `workspace lockfile ${lockName}`, packages: toLockedPackages(members, pkg, text, workspace!.file) });
            notes.push({ level: "info", message: `${pkg}: versions read from the workspace lockfile ${lockName} (${members.length} packages used by this project)`, path: pkg });
          } else if (!workspace) {
            notes.push({ level: "warning", message: `${pkg} declares ${count} dependencies but has no lockfile (package-lock.json, pnpm-lock.yaml or yarn.lock), here or in its workspace root: their versions are not known, so they are not checked for vulnerabilities`, path: pkg });
          }
        }
      } catch {
        // not a package manifest of ours to judge
      }
    }
  }

  // NuGet.
  const central = new Map<string, string>();

  for (const f of found.filter((f) => path.posix.basename(f) === "Directory.Packages.props")) {
    try {
      for (const [k, v] of parsePackageVersions(await read(f))) {
        central.set(k, v);
      }
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${f}: ${(error as Error).message}`, path: f });
    }
  }

  const projectFiles = found.filter((f) => /\.(cs|fs|vb)proj$/i.test(f));
  const covered = new Set<string>();

  for (const assetsFile of found.filter((f) => f.endsWith("obj/project.assets.json"))) {
    try {
      const assets = parseProjectAssets(await read(assetsFile));
      const projectRel = assets.projectPath ? toPosix(path.relative(baseDir, assets.projectPath)) : null;
      const project = projectRel && projectFiles.includes(projectRel) ? projectRel : projectFiles.find((p) => dirOf(p) === dirOf(dirOf(assetsFile)));

      if (!project) {
        continue;
      }

      // A project with a NuGet lockfile is read from the lockfile below.
      if (byDir.get(dirOf(project))?.has("packages.lock.json")) {
        continue;
      }

      const text = await read(project);

      covered.add(project);
      manifests.push({
        path: project,
        ecosystem: "NuGet",
        kind: "restored .NET project (obj/project.assets.json)",
        packages: assets.packages.map((p) => ({ ...p, manifest: project, line: p.direct ? lineOf(text, `"${p.name}"`) : 1 })),
      });
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${assetsFile}: ${(error as Error).message}`, path: assetsFile });
    }
  }

  for (const lock of found.filter((f) => path.posix.basename(f) === "packages.lock.json")) {
    await attempt(lock, "NuGet", "NuGet lockfile", (t) => parseNugetLock(t, lock));

    for (const p of projectFiles) {
      if (dirOf(p) === dirOf(lock)) {
        covered.add(p);
      }
    }
  }

  for (const project of projectFiles) {
    if (covered.has(project)) {
      continue;
    }

    try {
      const { packages, unresolved } = parseProjectFile(await read(project), project, central);

      if (packages.length > 0) {
        manifests.push({ path: project, ecosystem: "NuGet", kind: ".NET project file", packages });
        notes.push({
          level: "info",
          message: `${project}: only the ${packages.length} direct package reference(s) are checked; restore the project (dotnet restore) or enable a NuGet lockfile to check the transitive packages too`,
          path: project,
        });
      }

      if (unresolved.length > 0) {
        notes.push({ level: "warning", message: `${project}: the version of ${unresolved.join(", ")} is a range or is missing, so it is not checked; restore the project or pin the version`, path: project });
      }
    } catch (error) {
      notes.push({ level: "warning", message: `Cannot read ${project}, its dependencies are not checked: ${(error as Error).message}`, path: project });
    }
  }

  for (const config of found.filter((f) => path.posix.basename(f) === "packages.config")) {
    await attempt(config, "NuGet", "packages.config", (t) => parsePackagesConfig(t, config));
  }

  // Registry settings are read like the manifests: only from inside the project.
  await markPrivateRegistries(manifests, async (rel) => ((await isInside(realBase, path.join(baseDir, rel))) ? read(rel) : Promise.reject(new Error("outside"))));
  manifests.sort((a, b) => compareStrings(a.path, b.path));

  return { manifests, notes };
}

/**
 * True when the lockfile of a parent folder (inside the project) locks this folder too: it names the folder as a
 * workspace member (pnpm importers, npm `packages` keys, yarn `workspace:` entries). A parent lockfile that does
 * not name it does not lock its dependencies, so its package.json is reported like one without a lockfile.
 */
async function coveredByAncestorLock(dir: string, byDir: Map<string, Set<string>>, read: (rel: string) => Promise<string>): Promise<boolean> {
  let d = dir;

  while (d !== "." && d !== "/" && d !== "") {
    d = path.posix.dirname(d);
    const names = byDir.get(d);
    const lock = names && ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"].find((n) => names.has(n));

    if (!lock) {
      continue;
    }

    const member = d === "." ? dir : dir.slice(d.length + 1);

    try {
      const text = await read(d === "." ? lock : `${d}/${lock}`);
      const quoted = (q: string) => text.includes(`${q}${member}${q}`);

      if (quoted('"') || quoted("'") || new RegExp(`^\\s+${member.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\s*$`, "m").test(text) || text.includes(`workspace:${member}`)) {
        return true;
      }
    } catch {
      return true; // an unreadable lockfile is reported where it is read
    }
  }

  return false;
}
