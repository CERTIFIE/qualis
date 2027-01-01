import { GitCommand } from "./git-command.js";
import { GitRepository } from "./git-repository.js";
import type { NewCodeBaseline } from "./new-code-baseline.js";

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

type DefaultReference = { ref: string; source: "ci" | "origin/HEAD" | "guess" } | { ref: null; problem: string };

/** Finds where the new code of a project starts. */
export class NewCodeDetector {
  private static readonly CI_BASE_VARIABLES = [
    "GITHUB_BASE_REF",
    "SYSTEM_PULLREQUEST_TARGETBRANCH",
    "CI_MERGE_REQUEST_TARGET_BRANCH_NAME",
  ];

  private static readonly FETCH_HINT =
    "fetch the full history (e.g. actions/checkout with fetch-depth: 0, or git fetch --unshallow) or set newCode.reference";

  private constructor(
    private readonly cwd: string,
    private readonly shallow: boolean,
  ) {}

  /**
   * Resolves the new-code baseline. With `auto`, the default branch is used and there is no new code when HEAD is on
   * the default branch itself. An explicit reference that does not exist throws.
   */
  static async detect(cwd: string, reference: string | null): Promise<NewCodeDetection> {
    if (reference === null) {
      return { status: "disabled", message: "new-code detection is disabled" };
    }

    if (!(await GitRepository.isWorkTree(cwd))) {
      return { status: "unavailable", message: "the project is not in a git work tree" };
    }

    const detector = new NewCodeDetector(cwd, await GitRepository.isShallow(cwd));

    if (reference !== "auto") {
      if (!(await GitRepository.refExists(cwd, reference))) {
        throw new Error(
          `New-code reference "${reference}" does not exist in the git repository${detector.shallowNote()}`,
        );
      }

      return detector.baseline(reference);
    }

    const auto = await detector.autoReference();

    return typeof auto === "string" ? detector.baseline(auto) : auto;
  }

  private shallowNote(): string {
    return this.shallow ? `; the clone is shallow: ${NewCodeDetector.FETCH_HINT}` : "";
  }

  /** The default branch to compare against, or why there is none or no new code. */
  private async autoReference(): Promise<string | NewCodeDetection> {
    const detected = await this.defaultReference();

    if (detected.ref === null) {
      const hint = this.shallow ? this.shallowNote() : `: ${NewCodeDetector.FETCH_HINT}`;

      return { status: "unavailable", message: `${detected.problem}${hint}` };
    }

    const head = await GitCommand.tryRun(this.cwd, ["rev-parse", "HEAD"]);
    const target = await GitCommand.tryRun(this.cwd, ["rev-parse", `${detected.ref}^{commit}`]);

    if (!head) {
      return { status: "unavailable", message: "HEAD has no commit" };
    }

    if (head !== target) {
      return detected.ref;
    }

    // A shallow single-branch clone of a feature branch points origin/HEAD at that branch:
    // the "default branch" is then only the branch that was cloned.
    const name = detected.ref.replace(/^origin\//, "");

    if (
      this.shallow &&
      detected.source === "origin/HEAD" &&
      !["main", "master"].includes(name) &&
      (await GitRepository.remoteBranchCount(this.cwd)) <= 1
    ) {
      return {
        status: "unavailable",
        message: `only "${name}" was cloned, so the default branch is unknown; the clone is shallow: ${NewCodeDetector.FETCH_HINT}`,
      };
    }

    return {
      status: "reference-branch",
      message: `HEAD is the reference branch ${detected.ref}: there is no new code`,
    };
  }

  /** The commit HEAD shares with the reference. */
  private async baseline(ref: string): Promise<NewCodeDetection> {
    const base = await this.mergeBase(ref);

    if (!base) {
      return {
        status: "unavailable",
        message: `HEAD and ${ref} have no common commit in the clone${this.shallowNote()}`,
      };
    }

    return { status: "detected", baseline: { reference: ref, baseRevision: base } };
  }

  /** Detects the default branch to compare against: CI base branch, origin/HEAD, main or master. */
  private async defaultReference(): Promise<DefaultReference> {
    const variable = NewCodeDetector.CI_BASE_VARIABLES.find((v) => process.env[v]);
    const value = variable === undefined ? undefined : process.env[variable];

    if (variable !== undefined && value) {
      const name = value.replace(/^refs\/heads\//, "");

      for (const candidate of [`origin/${name}`, name]) {
        if (await GitRepository.refExists(this.cwd, candidate)) {
          return { ref: candidate, source: "ci" };
        }
      }

      // The CI names the target branch of a pull request: not finding it is a broken checkout, not the default branch.
      return { ref: null, problem: `the target branch "${name}" (${variable}) is not in the clone` };
    }

    const originHead = await GitCommand.tryRun(this.cwd, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]);

    if (!originHead) {
      return (
        (await this.guess((candidate) => GitRepository.refExists(this.cwd, candidate))) ?? {
          ref: null,
          problem: "no default branch was found (origin/HEAD, main or master)",
        }
      );
    }

    const ref = originHead.replace(/^refs\/remotes\//, "");

    // git sets origin/HEAD when it clones and seldom updates it: it can name a branch that is no longer the default one,
    // or an old history. In a shallow clone a missing common commit says nothing.
    const isStale = !this.shallow && !(await this.sharesHistory(ref));
    const other = isStale ? await this.guess((candidate) => this.sharesHistory(candidate)) : null;

    return other ?? { ref, source: "origin/HEAD" };
  }

  /** The first of the usual names of a default branch that is suitable; null when none is. */
  private async guess(isSuitable: (ref: string) => Promise<boolean>): Promise<DefaultReference | null> {
    for (const candidate of ["origin/main", "origin/master", "main", "master"]) {
      if (await isSuitable(candidate)) {
        return { ref: candidate, source: "guess" };
      }
    }

    return null;
  }

  private async sharesHistory(ref: string): Promise<boolean> {
    return (await this.mergeBase(ref)) !== null;
  }

  private async mergeBase(ref: string): Promise<string | null> {
    return await GitCommand.tryRun(this.cwd, ["merge-base", "HEAD", ref]);
  }
}
