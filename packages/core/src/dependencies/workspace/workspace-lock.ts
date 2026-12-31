import { existsSync, lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { stripBom } from "@qualis/plugin-api";
import type { LockedPackage } from "../locked-package.js";
import { Registries } from "../registries.js";
import type { MemberPackage } from "./member-package.js";
import { NpmWorkspaceLock } from "./npm-workspace-lock.js";
import type { PackageJson } from "./package-json.js";
import { PnpmWorkspaceLock } from "./pnpm-workspace-lock.js";
import { YarnWorkspaceLock } from "./yarn-workspace-lock.js";

/**
 * The lockfile of the workspace a project belongs to. Workspace members (npm, pnpm and yarn workspaces) have no
 * lockfile of their own: it is in the workspace root, which may be above the analysed project. Only the packages the
 * member uses are read from it: its own dependencies and theirs, transitively.
 */
export class WorkspaceLock {
  private static readonly LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"];
  /** Folders climbed at most from the project to its workspace root. */
  private static readonly MAX_LEVELS = 8;

  /**
   * @param file absolute path of the lockfile
   * @param member path of the member folder relative to the lockfile's folder, forward slashes
   */
  private constructor(
    readonly file: string,
    readonly member: string,
  ) {}

  /**
   * The lockfile of the workspace the folder belongs to, looked up in the parent folders. Only a folder
   * that declares a workspace (`workspaces` in package.json, pnpm-workspace.yaml) or is the root of the
   * git work tree counts, and the climb stops at the git root: an unrelated lockfile higher up is never used.
   */
  static find(projectDir: string): WorkspaceLock | null {
    const project = path.resolve(projectDir);

    // The project is the repository root: nothing above it belongs to it.
    if (existsSync(path.join(project, ".git"))) {
      return null;
    }

    let dir = project;

    for (let i = 0; i < WorkspaceLock.MAX_LEVELS && path.dirname(dir) !== dir; i++) {
      dir = path.dirname(dir);

      const lock = WorkspaceLock.LOCKFILES.find((l) => WorkspaceLock.isPlainFile(path.join(dir, l)));
      const gitRoot = existsSync(path.join(dir, ".git"));

      if (lock && (gitRoot || WorkspaceLock.isWorkspaceRoot(dir))) {
        return new WorkspaceLock(path.join(dir, lock), path.relative(dir, project).split(path.sep).join("/"));
      }

      if (gitRoot) {
        return null;
      }
    }

    return null;
  }

  /** True when the folder declares a workspace. */
  private static isWorkspaceRoot(dir: string): boolean {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return true;
    }

    try {
      const text = readFileSync(path.join(dir, "package.json"), "utf8");

      return Boolean((JSON.parse(stripBom(text)) as PackageJson).workspaces);
    } catch {
      return false;
    }
  }

  /** A real file, not a link: a link could lead anywhere. */
  private static isPlainFile(file: string): boolean {
    try {
      return lstatSync(file).isFile();
    } catch {
      return false;
    }
  }

  /** A real file's content (not a link), or null. */
  private static readPlain(file: string): string | null {
    try {
      return lstatSync(file).isFile() ? readFileSync(file, "utf8") : null;
    } catch {
      return null;
    }
  }

  /** Line of `"name":` in a package.json (1 when absent). */
  private static lineInPackageJson(text: string, name: string): number {
    const at = text.indexOf(`${JSON.stringify(name)}:`);

    return at < 0 ? 1 : text.slice(0, at).split("\n").length;
  }

  /** The packages of the member, read from the lockfile's text; null when the lockfile does not list the member. */
  members(lockText: string, pkg: PackageJson): MemberPackage[] | null {
    const base = path.basename(this.file);

    if (base === "pnpm-lock.yaml") {
      return PnpmWorkspaceLock.members(lockText, this.member);
    }

    if (base === "yarn.lock") {
      return YarnWorkspaceLock.members(lockText, pkg);
    }

    return NpmWorkspaceLock.members(lockText, this.member, pkg);
  }

  /**
   * The member's packages as locked packages of its package.json (`manifest`, with its `text`). A package served by
   * a private registry (its `resolved` URL, or the registry the workspace root's `.npmrc` / `.yarnrc.yml` sets for
   * it) is marked as such, so that its name is never sent to the advisory databases.
   */
  lockedPackages(members: MemberPackage[], manifest: string, text: string): LockedPackage[] {
    const root = path.dirname(this.file);
    const config = Registries.parseConfig(
      WorkspaceLock.readPlain(path.join(root, ".npmrc")),
      WorkspaceLock.readPlain(path.join(root, ".yarnrc.yml")),
    );

    return members.map((p) => {
      const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
      const registry = Registries.privateRegistry(p.resolved) ?? ((scope && config.scopes.get(scope)) || config.all);

      return {
        ecosystem: "npm",
        name: p.name,
        version: p.version,
        manifest,
        line: WorkspaceLock.lineInPackageJson(text, p.via),
        direct: p.direct,
        dev: p.dev,
        ...(registry && { registry }),
      };
    });
  }
}
