import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GitRepository } from "../src/git/git-repository.js";
import { gitPath } from "./git-path.js";

let repo: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-history-")));
  git(["init", "-q"]);
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

function git(args: string[], env: Record<string, string> = {}): string {
  return execFileSync(gitPath(), ["-c", "commit.gpgsign=false", ...args], {
    cwd: repo,
    stdio: "pipe",
    env: { ...process.env, ...env },
  }).toString();
}

function commit(email: string, date: string, file = "a.txt"): void {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), `${email} ${date}`);
  git(["add", "-A"]);

  git(["commit", "-qm", "change"], {
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: email,
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@t",
  });
}

const history = async (dir = repo) => (await GitRepository.vcsInfo(dir))?.history;

describe("the commit history", () => {
  it("counts commits, authors and the days each of them committed", async () => {
    commit("a@x", "2026-01-02T10:00:00+01:00");
    commit("A@x", "2026-01-02T18:00:00+01:00");
    commit("b@x", "2026-01-02T12:00:00+01:00");
    commit("a@x", "2026-02-03T23:30:00-08:00", "sub/b.txt");

    expect(await history()).toEqual({
      commits: 4,
      authors: 2,
      authorDays: 3,
      firstDay: "2026-01-02",
      lastDay: "2026-02-03",
    });

    expect(await history(path.join(repo, "sub"))).toMatchObject({ commits: 1, authors: 1, firstDay: "2026-02-03" });
  });

  it("is absent without commits and in a shallow clone", async () => {
    expect(await history()).toBeUndefined();
    commit("a@x", "2026-01-02T10:00:00Z");
    commit("a@x", "2026-01-03T10:00:00Z");
    git(["clone", "-q", "--depth", "1", `file://${repo}`, "shallow"]);

    expect(await history(path.join(repo, "shallow"))).toBeUndefined();
  });

  it.skipIf(process.platform === "win32")("runs no program the repository names to check signatures", async () => {
    const marker = path.join(repo, "ran");
    const program = path.join(repo, "gpg.sh");

    commit("a@x", "2026-01-02T10:00:00Z");
    writeFileSync(program, `#!/bin/sh\ntouch "${marker}"\n`);
    chmodSync(program, 0o755);
    const signed = git(["cat-file", "commit", "HEAD"]).replace(
      "\n\n",
      "\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n",
    );
    const file = path.join(repo, "signed");

    writeFileSync(file, signed);
    git(["update-ref", "HEAD", git(["hash-object", "-t", "commit", "-w", file]).trim()]);
    git(["config", "gpg.program", program]);
    git(["config", "gpg.openpgp.program", program]);
    git(["config", "log.showSignature", "true"]);

    expect((await history())?.commits).toBe(1);
    expect(existsSync(marker)).toBe(false);
  });
});
