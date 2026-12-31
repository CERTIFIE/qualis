import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { I18n } from "../i18n/i18n";

type Commit = { revision: string; date: string };

export type Staleness =
  | { state: "current"; branch: string }
  /** The branch has `commits` newer commits in the folder; `last` is the newest of them. */
  | { state: "behind"; branch: string; commits: number; last: Commit }
  /** The analysed commit is no longer on the branch (rebased or reset); `last` is the branch's newest commit in the folder. */
  | { state: "moved"; branch: string; last: Commit };

/** A state of an analysis that is not up to date. */
export type Stale = Exclude<Staleness, { state: "current" }>;

/**
 * Is an analysis behind its branch? The report records the commit and branch it analysed (analysis.vcs); the project
 * folder's git repository knows where that branch is now. Only commits that touch the project folder count, so the
 * projects of a monorepo (a solution) are not marked by each other's changes. Server side only (runs git).
 */
export class BranchStaleness {
  private static readonly exec = promisify(execFile);
  /** The repository's own configuration runs no program: no signature check, no file monitor, no fetch of missing objects. */
  private static readonly SAFE_CONFIG = [
    "log.showSignature=false",
    "core.fsmonitor=false",
    "safe.bareRepository=explicit",
  ].flatMap((setting) => ["-c", setting]);

  private static readonly SAFE_ENV = { GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1" };
  /** Pages ask for the same projects often (the Projects page, a solution, a project): keep each answer for a while. */
  private static readonly TTL_MS = 10_000;
  private static readonly cache = new Map<string, { at: number; value: Promise<Staleness | null> }>();

  /**
   * How the analysis of `revision` on `branch` compares with the branch in `folder` now. Null when it cannot be known:
   * no branch or commit in the report, no git repository, or a branch or commit the repository does not have.
   */
  static of(folder: string | null, branch: string | null, revision: string | null): Promise<Staleness | null> {
    if (!folder || !branch || !revision || !/^[0-9a-f]{7,64}$/i.test(revision) || branch.startsWith("-")) {
      return Promise.resolve(null);
    }

    const key = `${folder}\0${branch}\0${revision}`;
    const hit = BranchStaleness.cache.get(key);

    if (hit && Date.now() - hit.at < BranchStaleness.TTL_MS) {
      return hit.value;
    }

    const value = BranchStaleness.compute(folder, branch, revision);

    BranchStaleness.cache.set(key, { at: Date.now(), value });

    return value;
  }

  /** "5 commits behind" / "Branch moved": the short label of a stale analysis. */
  static label(s: Stale, { t }: I18n): string {
    if (s.state === "moved") {
      return t("stale.branchMoved");
    }

    return t("stale.commitsBehind", { count: s.commits });
  }

  /** What a stale analysis misses, for a tooltip: "Analysed at 3a2b1c0; main is now at 9f8e7d6 (2 h ago)". */
  static title(s: Stale, revision: string | null, { t, format }: I18n): string {
    const now = {
      branch: s.branch,
      latest: s.last.revision.slice(0, 7),
      ago: format.ago(s.last.date),
    };

    return s.state === "behind"
      ? t("stale.titleBehind", { analysed: revision?.slice(0, 7) ?? "?", ...now })
      : t("stale.titleMoved", now);
  }

  private static async compute(folder: string, branch: string, revision: string): Promise<Staleness | null> {
    const git = (...args: string[]) => BranchStaleness.git(folder, args);
    const tip = await git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`);

    if (!tip) {
      return null;
    }

    if (tip.startsWith(revision)) {
      return { state: "current", branch };
    }

    if ((await git("cat-file", "-e", `${revision}^{commit}`)) === null) {
      return null;
    }

    if ((await git("merge-base", "--is-ancestor", revision, tip)) === null) {
      const last = await BranchStaleness.lastCommit(folder, tip);

      return last && { state: "moved", branch, last };
    }

    const range = `${revision}..${tip}`;
    const commits = Number(await git("rev-list", "--count", range, "--", "."));

    if (!commits) {
      return { state: "current", branch };
    }

    const last = await BranchStaleness.lastCommit(folder, range);

    return last && { state: "behind", branch, commits, last };
  }

  /** The newest commit of a range or ref that touches the folder. */
  private static async lastCommit(folder: string, range: string): Promise<Commit | null> {
    const out = await BranchStaleness.git(folder, ["log", "-1", "--format=%H%x00%cI", range, "--", "."]);
    const [revision, date] = out?.split("\0") ?? [];

    return revision && date ? { revision, date } : null;
  }

  /** Output of a git command in `cwd`, or null when it fails (no repository, unknown ref, git missing, timeout). */
  private static async git(cwd: string, args: readonly string[]): Promise<string | null> {
    try {
      const { stdout } = await BranchStaleness.exec("git", ["-C", cwd, ...BranchStaleness.SAFE_CONFIG, ...args], {
        env: { ...process.env, ...BranchStaleness.SAFE_ENV },
        timeout: 5000,
        maxBuffer: 1024 * 1024,
      });

      return stdout.trim();
    } catch {
      return null;
    }
  }
}
