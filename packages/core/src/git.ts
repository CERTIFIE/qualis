import { execFile } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { devNull } from "node:os";
import path from "node:path";
import type { VcsInfo } from "@qualis/schema";

const MAX_BUFFER = 256 * 1024 * 1024;

// The analysed folder is not trusted, and neither is its .git/config: a downloaded archive or a shared work tree can
// set keys that make git run commands (core.fsmonitor, filter drivers, diff drivers, hooks). Every git call
// overrides them on the command line, which takes precedence over every configuration file.

/** Configuration that never lets git run a program while Qualis reads the repository. */
const SAFE_CONFIG = [
  "core.quotepath=off",
  "core.fsmonitor=false",
  `core.hooksPath=${devNull}`,
  "core.pager=cat",
  "diff.external=",
  "protocol.allow=never",
];

/** Keys of drivers that run a command: filter.<name>.clean|smudge|process, diff.<name>.textconv|command, merge.<name>.driver. */
const DRIVER_KEYS = "^(filter\\..+\\.(clean|smudge|process)|diff\\..+\\.(textconv|command)|merge\\..+\\.driver)$";

const executables = new Map<string, string>();

/**
 * The absolute path of a program found in PATH. A program is never looked up in the current folder: on Windows a
 * plain name would also find a git.exe committed to the analysed project when the process runs in it.
 */
export function findExecutable(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const cached = executables.get(name);

  if (cached) {
    return cached;
  }

  const windows = process.platform === "win32";
  const extensions = windows ? (env["PATHEXT"] ?? ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean) : [""];

  for (const dir of (env["PATH"] ?? env["Path"] ?? "").split(path.delimiter)) {
    if (!dir || !path.isAbsolute(dir)) {
      // "" and relative entries mean the current folder
      continue;
    }

    for (const ext of windows && path.extname(name) === "" ? extensions : [""]) {
      const candidate = path.join(dir, name + ext);

      try {
        if (!statSync(candidate).isFile()) {
          continue;
        }

        if (!windows) {
          accessSync(candidate, constants.X_OK);
        }

        executables.set(name, candidate);

        return candidate;
      } catch {
        // next candidate
      }
    }
  }

  return name;
}

function runGit(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      findExecutable("git"),
      args,
      { cwd, maxBuffer: MAX_BUFFER, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" } },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr.trim() || error.message));
        } else {
          resolve(stdout);
        }
      },
    );
  });
}

const driverOverrides = new Map<string, Promise<string[]>>();

/** `-c <key>=` for every command driver the repository configures, so that git runs none of them. */
function neutralizedDrivers(cwd: string): Promise<string[]> {
  let overrides = driverOverrides.get(cwd);

  if (!overrides) {
    // Reading the configuration runs nothing; the keys found are then emptied on every call.
    overrides = runGit(cwd, ["config", "--includes", "--name-only", "--get-regexp", DRIVER_KEYS])
      .then((out) => out.split("\n").map((k) => k.trim()).filter(Boolean).flatMap((key) => ["-c", `${key}=`]))
      .catch(() => []);
    driverOverrides.set(cwd, overrides);
  }

  return overrides;
}

/** Runs git in `cwd` with a configuration that runs no program of the repository; resolves stdout, rejects on non-zero exit. */
export async function git(cwd: string, args: string[]): Promise<string> {
  const safe = SAFE_CONFIG.flatMap((c) => ["-c", c]);

  return runGit(cwd, [...safe, ...(await neutralizedDrivers(cwd)), ...args]);
}

async function tryGit(cwd: string, args: string[]): Promise<string | null> {
  try {
    return (await git(cwd, args)).trim();
  } catch {
    return null;
  }
}

export async function isGitWorkTree(cwd: string): Promise<boolean> {
  return (await tryGit(cwd, ["rev-parse", "--is-inside-work-tree"])) === "true";
}

export async function vcsInfo(cwd: string): Promise<VcsInfo | null> {
  if (!(await isGitWorkTree(cwd))) {
    return null;
  }

  const revision = await tryGit(cwd, ["rev-parse", "HEAD"]);
  const branch = await tryGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const status = await tryGit(cwd, ["status", "--porcelain", "--untracked-files=no"]);
  const prefix = await tryGit(cwd, ["rev-parse", "--show-prefix"]);

  return {
    type: "git",
    revision,
    branch: branch && branch !== "HEAD" ? branch : null,
    dirty: Boolean(status),
    ...(prefix !== null && { projectPath: prefix.replace(/\/+$/, "") }),
  };
}

/** Lists files not ignored by git (tracked and untracked), relative to `cwd`. */
export async function listGitFiles(cwd: string): Promise<string[]> {
  const out = await git(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);

  return [...new Set(out.split("\0").filter(Boolean))];
}

async function refExists(cwd: string, ref: string): Promise<boolean> {
  return (await tryGit(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])) !== null;
}

const CI_BASE_VARIABLES = ["GITHUB_BASE_REF", "SYSTEM_PULLREQUEST_TARGETBRANCH", "CI_MERGE_REQUEST_TARGET_BRANCH_NAME"] as const;

const FETCH_HINT = "fetch the full history (e.g. actions/checkout with fetch-depth: 0, or git fetch --unshallow) or set newCode.reference";

export async function isShallowRepository(cwd: string): Promise<boolean> {
  return (await tryGit(cwd, ["rev-parse", "--is-shallow-repository"])) === "true";
}

type DefaultReference =
  | { ref: string; source: "ci" | "origin/HEAD" | "guess" }
  | { ref: null; problem: string };

/** Detects the default branch to compare against: CI base branch, origin/HEAD, main or master. */
async function detectDefaultReference(cwd: string): Promise<DefaultReference> {
  const variable = CI_BASE_VARIABLES.find((v) => process.env[v]);

  if (variable) {
    const name = process.env[variable]!.replace(/^refs\/heads\//, "");

    for (const candidate of [`origin/${name}`, name]) {
      if (await refExists(cwd, candidate)) {
        return { ref: candidate, source: "ci" };
      }
    }

    // The CI names the target branch of a pull request: not finding it is a broken checkout, not the default branch.
    return { ref: null, problem: `the target branch "${name}" (${variable}) is not in the clone` };
  }

  const originHead = await tryGit(cwd, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]);

  if (originHead) {
    return { ref: originHead.replace(/^refs\/remotes\//, ""), source: "origin/HEAD" };
  }

  for (const candidate of ["origin/main", "origin/master", "main", "master"]) {
    if (await refExists(cwd, candidate)) {
      return { ref: candidate, source: "guess" };
    }
  }

  return { ref: null, problem: "no default branch was found (origin/HEAD, main or master)" };
}

export interface NewCodeBaseline {
  reference: string;
  baseRevision: string;
}

/**
 * Outcome of the new-code detection.
 * - `detected`: a baseline was found.
 * - `disabled`: new-code detection is off (`newCode.reference: null`).
 * - `reference-branch`: HEAD is the default branch itself, so there is no new code to compare.
 * - `unavailable`: new code should exist but cannot be determined (no git, shallow clone, missing base branch);
 *   `message` says why and how to fix it.
 */
export type NewCodeDetection =
  | { status: "detected"; baseline: NewCodeBaseline }
  | { status: "disabled" | "reference-branch"; message: string }
  | { status: "unavailable"; message: string };

/**
 * Resolves the new-code baseline. With `auto`, the default branch is used and
 * there is no new code when HEAD is on the default branch itself. An explicit
 * reference that does not exist throws.
 */
export async function detectNewCode(cwd: string, reference: string | null): Promise<NewCodeDetection> {
  if (reference === null) {
    return { status: "disabled", message: "new-code detection is disabled" };
  }

  if (!(await isGitWorkTree(cwd))) {
    return { status: "unavailable", message: "the project is not in a git work tree" };
  }

  const shallow = await isShallowRepository(cwd);
  const shallowNote = shallow ? `; the clone is shallow: ${FETCH_HINT}` : "";
  let ref = reference;

  if (reference === "auto") {
    const detected = await detectDefaultReference(cwd);

    if (detected.ref === null) {
      return { status: "unavailable", message: `${detected.problem}${shallow ? shallowNote : `: ${FETCH_HINT}`}` };
    }

    const head = await tryGit(cwd, ["rev-parse", "HEAD"]);
    const target = await tryGit(cwd, ["rev-parse", `${detected.ref}^{commit}`]);

    if (!head) {
      return { status: "unavailable", message: "HEAD has no commit" };
    }

    if (head === target) {
      // A shallow single-branch clone of a feature branch points origin/HEAD at that branch:
      // the "default branch" is then only the branch that was cloned.
      const name = detected.ref.replace(/^origin\//, "");

      if (shallow && detected.source === "origin/HEAD" && !["main", "master"].includes(name) && (await remoteBranchCount(cwd)) <= 1) {
        return {
          status: "unavailable",
          message: `only "${name}" was cloned, so the default branch is unknown; the clone is shallow: ${FETCH_HINT}`,
        };
      }

      return { status: "reference-branch", message: `HEAD is the reference branch ${detected.ref}: there is no new code` };
    }

    ref = detected.ref;
  } else if (!(await refExists(cwd, ref))) {
    throw new Error(`New-code reference "${reference}" does not exist in the git repository${shallowNote}`);
  }

  const base = await tryGit(cwd, ["merge-base", "HEAD", ref]);

  if (!base) {
    return {
      status: "unavailable",
      message: `HEAD and ${ref} have no common commit in the clone${shallow ? shallowNote : ""}`,
    };
  }

  return { status: "detected", baseline: { reference: ref, baseRevision: base } };
}

async function remoteBranchCount(cwd: string): Promise<number> {
  const out = await tryGit(cwd, ["for-each-ref", "--format=%(refname)", "refs/remotes/origin"]);

  return (out ?? "").split("\n").filter((r) => r && r !== "refs/remotes/origin/HEAD").length;
}

/** The new-code baseline, or null when there is none (see {@link detectNewCode} for the reason). */
export async function resolveNewCodeBaseline(cwd: string, reference: string | null): Promise<NewCodeBaseline | null> {
  const detection = await detectNewCode(cwd, reference);

  return detection.status === "detected" ? detection.baseline : null;
}

/** Parses `git diff --unified=0` output into added/changed line numbers per file. */
export function parseUnifiedDiff(diff: string): Map<string, number[]> {
  const result = new Map<string, number[]>();
  let current: number[] | null = null;

  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      const target = line.slice(4).trim();

      if (target === "/dev/null") {
        current = null;
      } else {
        const p = target.startsWith("b/") ? target.slice(2) : target;

        current = result.get(p) ?? [];
        result.set(p, current);
      }

      continue;
    }

    if (current && line.startsWith("@@")) {
      const match = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);

      if (!match) {
        continue;
      }

      const start = Number(match[1]);
      const count = match[2] === undefined ? 1 : Number(match[2]);

      for (let i = 0; i < count; i++) {
        current.push(start + i);
      }
    }
  }

  return result;
}

/**
 * Lines added or changed since `baseRevision` (working tree included), per file
 * relative to `cwd`. Untracked files are reported with `"all"`.
 */
export async function changedLines(cwd: string, baseRevision: string): Promise<Map<string, number[] | "all">> {
  const diff = await git(cwd, ["diff", "--unified=0", "--no-color", "--no-ext-diff", "--no-textconv", "--relative", baseRevision, "--", "."]);
  const result = new Map<string, number[] | "all">(parseUnifiedDiff(diff));
  const untracked = await git(cwd, ["ls-files", "-z", "--others", "--exclude-standard"]);

  for (const file of untracked.split("\0").filter(Boolean)) {
    result.set(file, "all");
  }

  return result;
}
