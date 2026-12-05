import { existsSync, lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseRegistryConfig, privateRegistry, type LockedPackage } from "./lockfiles.js";
import type { PackageJson, MemberPackage } from "./workspace-graph.js";
import { npmMemberPackages } from "./workspace-npm.js";
import { pnpmMemberPackages } from "./workspace-pnpm.js";
import { yarnMemberPackages } from "./workspace-yarn.js";

export { yarnMemberPackages } from "./workspace-yarn.js";
export { parseBlockYaml, pnpmMemberPackages } from "./workspace-pnpm.js";
export { npmMemberPackages } from "./workspace-npm.js";
export type { MemberPackage } from "./workspace-graph.js";

/**
 * Workspace members (npm, pnpm and yarn workspaces) have no lockfile of their own: the lockfile is in the
 * workspace root, which may be above the analysed project. This module finds that lockfile and reads from
 * it only the packages the member uses: its own dependencies and theirs, transitively.
 */

const LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock"] as const;

/** Folders climbed at most from the project to its workspace root. */
const MAX_LEVELS = 8;

export interface WorkspaceLock {
  /** Absolute path of the lockfile. */
  file: string;
  /** Path of the member folder relative to the lockfile's folder, forward slashes. */
  member: string;
}

const readJson = (file: string): PackageJson | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, "")) as PackageJson;
  } catch {
    return null;
  }
};

/** True when the folder declares a workspace (or is the root of the git work tree). */
function isWorkspaceRoot(dir: string): boolean {
  if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    return true;
  }

  const pkg = existsSync(path.join(dir, "package.json")) ? readJson(path.join(dir, "package.json")) : null;

  return Boolean(pkg?.workspaces);
}

/**
 * The lockfile of the workspace the folder belongs to, looked up in the parent folders. Only a folder
 * that declares a workspace (`workspaces` in package.json, pnpm-workspace.yaml) or is the root of the
 * git work tree counts, and the climb stops at the git root: an unrelated lockfile higher up is never used.
 */
export function findWorkspaceLock(projectDir: string): WorkspaceLock | null {
  const project = path.resolve(projectDir);

  if (existsSync(path.join(project, ".git"))) {
    // the project is the repository root
    return null;
  }

  let dir = project;

  for (let i = 0; i < MAX_LEVELS; i++) {
    const parent = path.dirname(dir);

    if (parent === dir) {
      return null;
    }

    dir = parent;
    // A real file: a link could lead anywhere.
    const lock = LOCKFILES.find((l) => {
      try {
        return lstatSync(path.join(dir, l)).isFile();
      } catch {
        return false;
      }
    });
    const gitRoot = existsSync(path.join(dir, ".git"));

    if (lock && (gitRoot || isWorkspaceRoot(dir))) {
      return { file: path.join(dir, lock), member: path.relative(dir, project).split(path.sep).join("/") };
    }

    if (gitRoot) {
      return null;
    }
  }

  return null;
}

/** The packages of a workspace member, read from the workspace lockfile; null when the lockfile does not list the member. */
export function memberPackages(lockFile: string, lockText: string, member: string, pkg: PackageJson): MemberPackage[] | null {
  const base = path.basename(lockFile);

  if (base === "pnpm-lock.yaml") {
    return pnpmMemberPackages(lockText, member);
  }

  if (base === "yarn.lock") {
    return yarnMemberPackages(lockText, pkg);
  }

  return npmMemberPackages(lockText, member, pkg);
}

/** Line of `"name":` in a package.json (1 when absent). */
export function lineInPackageJson(text: string, name: string): number {
  const at = text.indexOf(`${JSON.stringify(name)}:`);

  if (at < 0) {
    return 1;
  }

  return text.slice(0, at).split("\n").length;
}

export type { PackageJson };

/** A real file's content (not a link), or null. */
function readPlain(file: string): string | null {
  try {
    return lstatSync(file).isFile() ? readFileSync(file, "utf8") : null;
  } catch {
    return null;
  }
}

/**
 * The member's packages as locked packages of its package.json. A package served by a private registry (its
 * `resolved` URL, or the registry the workspace root's `.npmrc` / `.yarnrc.yml` sets for it) is marked as such,
 * so that its name is never sent to the advisory databases.
 */
export function toLockedPackages(members: MemberPackage[], manifest: string, text: string, lockFile: string): LockedPackage[] {
  const root = path.dirname(lockFile);
  const config = parseRegistryConfig(readPlain(path.join(root, ".npmrc")), readPlain(path.join(root, ".yarnrc.yml")));

  return members.map((p) => {
    const scope = p.name.startsWith("@") ? p.name.slice(0, p.name.indexOf("/")).toLowerCase() : null;
    const registry = privateRegistry(p.resolved) ?? ((scope && config.scopes.get(scope)) || config.all);

    return {
      ecosystem: "npm",
      name: p.name,
      version: p.version,
      manifest,
      line: lineInPackageJson(text, p.via),
      direct: p.direct,
      dev: p.dev,
      ...(registry && { registry }),
    };
  });
}
