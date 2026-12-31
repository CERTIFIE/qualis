import { readFile } from "node:fs/promises";
import path from "node:path";
import { PosixPaths } from "../../posix-paths.js";
import { LockText } from "../lock-text.js";
import { WorkspaceLock, type PackageJson } from "../workspace/index.js";
import type { ManifestFiles } from "./manifest-files.js";
import { NpmLock } from "./npm-lock.js";
import { PnpmLock } from "./pnpm-lock.js";
import { YarnLock } from "./yarn-lock.js";

/** The npm manifests: one lockfile per folder; a package.json without one is read from its workspace lockfile. */
export class NpmManifests {
  private static readonly LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"];

  private constructor(private readonly files: ManifestFiles) {}

  static async read(files: ManifestFiles): Promise<void> {
    const reader = new NpmManifests(files);

    for (const [dir, names] of files.byDir) {
      await reader.readFolder(dir, names);
    }
  }

  private static lockOf(names: Set<string> | undefined): string | undefined {
    return names && NpmManifests.LOCKFILES.find((n) => names.has(n));
  }

  private async readFolder(dir: string, names: Set<string>): Promise<void> {
    const rel = (n: string) => (dir === "." ? n : `${dir}/${n}`);
    const lock = NpmManifests.lockOf(names);

    if (lock === "pnpm-lock.yaml") {
      await this.files.attempt(rel(lock), "npm", "pnpm lockfile", (t) => PnpmLock.parse(t, rel(lock)));
    } else if (lock === "yarn.lock") {
      await this.files.attempt(rel(lock), "npm", "yarn lockfile", (t) => YarnLock.parse(t, rel(lock)));
    } else if (lock) {
      await this.files.attempt(rel(lock), "npm", "npm lockfile", (t) => NpmLock.parse(t, rel(lock)));
    } else if (names.has("package.json")) {
      await this.readPackageJson(dir, rel("package.json"));
    }
  }

  /** A package.json without a lockfile of its own: its dependencies are locked above it, or not at all. */
  private async readPackageJson(dir: string, pkg: string): Promise<void> {
    let text: string;
    let json: PackageJson;

    try {
      text = await this.files.read(pkg);
      // `null` is valid JSON too.
      json = (JSON.parse(text) as PackageJson | null) ?? {};
    } catch {
      // Not a package manifest of ours to judge.
      return;
    }

    const count = Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.optionalDependencies }).length;

    if (count === 0 || (await this.coveredByAncestorLock(dir))) {
      return;
    }

    // A workspace member: the lockfile is in the workspace root, above the project.
    const workspace = WorkspaceLock.find(path.join(this.files.baseDir, dir));

    if (workspace) {
      await this.readWorkspaceMember(workspace, pkg, text, json);
    } else {
      this.files.warn(
        `${pkg} declares ${count} dependencies but has no lockfile (package-lock.json, pnpm-lock.yaml or yarn.lock), here or in its workspace root: their versions are not known, so they are not checked for vulnerabilities`,
        pkg,
      );
    }
  }

  private async readWorkspaceMember(
    workspace: WorkspaceLock,
    pkg: string,
    text: string,
    json: PackageJson,
  ): Promise<void> {
    const lockName = PosixPaths.toPosix(path.relative(this.files.baseDir, workspace.file));

    try {
      const members = workspace.members((await readFile(workspace.file, "utf8")).replace(/^\uFEFF/, ""), json);

      if (!members) {
        this.files.warn(
          `${pkg}: the workspace lockfile ${lockName} does not list this folder (${workspace.member}) as a workspace member, so its dependencies are not checked; run the package manager's install in the workspace root`,
          pkg,
        );

        return;
      }

      this.files.manifests.push({
        path: pkg,
        ecosystem: "npm",
        kind: `workspace lockfile ${lockName}`,
        packages: workspace.lockedPackages(members, pkg, text),
      });

      this.files.info(
        `${pkg}: versions read from the workspace lockfile ${lockName} (${members.length} packages used by this project)`,
        pkg,
      );
    } catch (error) {
      this.files.warn(
        `Cannot read the workspace lockfile ${lockName} of ${pkg}, its dependencies are not checked: ${(error as Error).message}`,
        pkg,
      );
    }
  }

  /**
   * True when the lockfile of a parent folder (inside the project) locks this folder too: it names the folder as a
   * workspace member (pnpm importers, npm `packages` keys, yarn `workspace:` entries). A parent lockfile that does
   * not name it does not lock its dependencies, so its package.json is reported like one without a lockfile.
   */
  private async coveredByAncestorLock(dir: string): Promise<boolean> {
    for (let d = dir; d !== "." && d !== "/" && d !== "";) {
      d = path.posix.dirname(d);

      const lock = NpmManifests.lockOf(this.files.byDir.get(d));

      if (!lock) {
        continue;
      }

      const member = d === "." ? dir : dir.slice(d.length + 1);
      let text: string;

      try {
        text = await this.files.read(d === "." ? lock : `${d}/${lock}`);
      } catch {
        // An unreadable lockfile is reported where it is read.
        return true;
      }

      if (NpmManifests.namesMember(text, member)) {
        return true;
      }
    }

    return false;
  }

  private static namesMember(text: string, member: string): boolean {
    return (
      text.includes(`"${member}"`) ||
      text.includes(`'${member}'`) ||
      text.split("\n").some((line) => LockText.isIndentedKey(line, member)) ||
      text.includes(`workspace:${member}`)
    );
  }
}
