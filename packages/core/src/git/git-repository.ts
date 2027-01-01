import type { VcsInfo } from "@qualis/schema";
import { Strings } from "../strings.js";
import { CommitHistory } from "./commit-history.js";
import { GitCommand } from "./git-command.js";
import { UnifiedDiff } from "./unified-diff.js";

/** What Qualis reads from the git repository of the analysed project. */
export class GitRepository {
  /** Compares a submodule by its commit only: its files would be read by a git that follows the submodule's own configuration. */
  private static readonly SUBMODULES = "--ignore-submodules=dirty";

  /** The same format whatever the configuration says (`diff.mnemonicPrefix`, `diff.noprefix`, `diff.submodule`…). */
  private static readonly DIFF_FORMAT = [
    "--unified=0",
    "--inter-hunk-context=0",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "--submodule=short",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
  ];

  static async isWorkTree(cwd: string): Promise<boolean> {
    return (await GitCommand.tryRun(cwd, ["rev-parse", "--is-inside-work-tree"])) === "true";
  }

  /** The root of the work tree a folder is in; null outside one. */
  static async topLevel(cwd: string): Promise<string | null> {
    return await GitCommand.tryRun(cwd, ["rev-parse", "--show-toplevel"]);
  }

  static async isShallow(cwd: string): Promise<boolean> {
    return (await GitCommand.tryRun(cwd, ["rev-parse", "--is-shallow-repository"])) === "true";
  }

  /** The revision, branch and state of the work tree for the report; null outside a git work tree. */
  static async vcsInfo(cwd: string): Promise<VcsInfo | null> {
    if (!(await GitRepository.isWorkTree(cwd))) {
      return null;
    }

    const revision = await GitCommand.tryRun(cwd, ["rev-parse", "HEAD"]);
    const branch = await GitCommand.tryRun(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
    const status = await GitCommand.tryRun(cwd, [
      "status",
      "--porcelain",
      "--untracked-files=no",
      GitRepository.SUBMODULES,
    ]);
    const prefix = await GitCommand.tryRun(cwd, ["rev-parse", "--show-prefix"]);

    const history = await CommitHistory.read(cwd);

    return {
      type: "git",
      revision,
      branch: branch && branch !== "HEAD" ? branch : null,
      dirty: Boolean(status),
      ...(prefix !== null && { projectPath: Strings.trimChar(prefix, "/", { start: false }) }),
      ...(history && { history }),
    };
  }

  /** Lists files not ignored by git (tracked and untracked), relative to `cwd`. */
  static async listFiles(cwd: string): Promise<string[]> {
    const out = await GitCommand.run(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);

    return [...new Set(out.split("\0").filter(Boolean))];
  }

  /** Lists the files git tracks, relative to `cwd`. */
  static async trackedFiles(cwd: string): Promise<string[]> {
    const out = await GitCommand.run(cwd, ["ls-files", "-z", "--cached"]);

    return [...new Set(out.split("\0").filter(Boolean))];
  }

  static async refExists(cwd: string, ref: string): Promise<boolean> {
    return (await GitCommand.tryRun(cwd, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])) !== null;
  }

  /** The branches of `origin` in the clone, its HEAD left out. */
  static async remoteBranchCount(cwd: string): Promise<number> {
    const out = await GitCommand.tryRun(cwd, ["for-each-ref", "--format=%(refname)", "refs/remotes/origin"]);

    return (out ?? "").split("\n").filter((r) => r && r !== "refs/remotes/origin/HEAD").length;
  }

  /**
   * Lines added or changed since `baseRevision` (working tree included), per file
   * relative to `cwd`. Untracked files are reported with `"all"`.
   */
  static async changedLines(cwd: string, baseRevision: string): Promise<Map<string, number[] | "all">> {
    const diff = await GitCommand.run(cwd, [
      "diff",
      ...GitRepository.DIFF_FORMAT,
      GitRepository.SUBMODULES,
      "--relative",
      baseRevision,
      "--",
      ".",
    ]);
    const result = new Map<string, number[] | "all">(UnifiedDiff.parse(diff));
    const untracked = await GitCommand.run(cwd, ["ls-files", "-z", "--others", "--exclude-standard"]);

    for (const file of untracked.split("\0").filter(Boolean)) {
      result.set(file, "all");
    }

    return result;
  }

  /** The files of a revision, under `cwd` and relative to it, that hold one of these words. */
  static async filesWithWords(cwd: string, revision: string, words: readonly string[]): Promise<string[]> {
    const patterns = words.flatMap((word) => ["-e", word]);
    const args = ["grep", "-l", "-z", "-I", "-F", "-w", "--no-textconv", ...patterns, revision, "--", "."];
    // Without a match git fails.
    const out = await GitCommand.tryRun(cwd, args);

    return (out ?? "")
      .split("\0")
      .filter(Boolean)
      .map((file) => file.slice(revision.length + 1));
  }

  /** A file, relative to `cwd`, as it is in a revision; null when it cannot be read. */
  static async fileAt(cwd: string, revision: string, file: string): Promise<string | null> {
    return await GitCommand.tryRun(cwd, ["cat-file", "blob", `${revision}:./${file}`]);
  }
}
