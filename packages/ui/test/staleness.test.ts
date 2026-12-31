import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BranchStaleness } from "../lib/projects/branch-staleness";
import { findExecutable } from "@qualis/plugin-api";
import { english } from "./kit/i18n.tsx";

// A repository with two projects (api/ and web/), as in a solution.
let repo: string;
const gitPath = findExecutable("git");

if (gitPath === undefined) {
  throw new Error("These tests need git in PATH");
}

const git = (...args: string[]) => execFileSync(gitPath, ["-C", repo, ...args], { encoding: "utf8" }).trim();
const commit = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", `edit ${file}`);

  return git("rev-parse", "HEAD");
};

beforeAll(() => {
  repo = mkdtempSync(path.join(os.tmpdir(), "qualis-stale-"));
  git("init", "-q", "-b", "main");
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("staleness", () => {
  it("counts only the commits that touch the project folder", async () => {
    const analysed = commit("api/a.ts", "1");

    expect(await BranchStaleness.of(path.join(repo, "api"), "main", analysed)).toEqual({
      state: "current",
      branch: "main",
    });

    commit("web/w.ts", "1");

    // A change in another project of the repository does not make api stale.
    expect(await BranchStaleness.of(path.join(repo, "api"), "main", analysed.slice(0, 12))).toEqual({
      state: "current",
      branch: "main",
    });

    commit("api/a.ts", "2");
    const last = commit("api/b.ts", "1");
    const s = await BranchStaleness.of(path.join(repo, "api"), "main", analysed.slice(0, 10));

    expect(s).toMatchObject({ state: "behind", branch: "main", commits: 2, last: { revision: last } });

    expect(BranchStaleness.label(s as Exclude<typeof s, null | { state: "current" }>, english)).toBe(
      "2 commits behind",
    );
  });

  it("reports a branch that no longer contains the analysed commit", async () => {
    git("checkout", "-q", "-b", "topic");
    const analysed = commit("api/c.ts", "1");

    git("reset", "-q", "--hard", "HEAD~1");
    commit("api/c.ts", "2");

    expect(await BranchStaleness.of(path.join(repo, "api"), "topic", analysed)).toMatchObject({
      state: "moved",
      branch: "topic",
    });
  });

  it("runs no program named by the repository's git configuration", async () => {
    const marker = path.join(repo, "ran");
    const analysed = git("rev-parse", "HEAD");
    const signed = git("cat-file", "commit", commit("api/a.ts", "3")).replace(
      "\n\n",
      "\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n",
    );
    const revision = execFileSync(gitPath, ["-C", repo, "hash-object", "-t", "commit", "-w", "--stdin"], {
      input: `${signed}\n`,
      encoding: "utf8",
    }).trim();

    git("update-ref", "refs/heads/main", revision);
    writeFileSync(path.join(repo, "gpg.sh"), `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
    git("config", "log.showSignature", "true");
    git("config", "gpg.program", path.join(repo, "gpg.sh"));

    expect(await BranchStaleness.of(path.join(repo, "api"), "main", analysed)).toMatchObject({
      state: "behind",
      last: { revision },
    });

    expect(existsSync(marker)).toBe(false);
  });

  it("knows nothing without a folder, a branch the repository has, a commit or git", async () => {
    const head = git("rev-parse", "HEAD");

    expect(await BranchStaleness.of(null, "main", head)).toBeNull();
    expect(await BranchStaleness.of(path.join(repo, "api"), "missing", head)).toBeNull();
    expect(await BranchStaleness.of(path.join(repo, "api"), "main", "0123456789abcdef")).toBeNull();
    expect(await BranchStaleness.of(path.join(repo, "api"), "main", "not a sha")).toBeNull();
    expect(await BranchStaleness.of(os.tmpdir(), "main", head)).toBeNull();
  });
});
