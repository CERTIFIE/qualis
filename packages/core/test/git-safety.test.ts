// The .git/config of an analysed folder is part of what is analysed: whatever it says, git runs no program of it, and
// the changed lines are read the same way.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GitRepository } from "../src/git/git-repository.js";
import { gitPath } from "./git-path.js";

const IDENTITY = ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false"];

let repo: string;
let marker: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync(gitPath(), [...IDENTITY, ...args], { cwd, stdio: "pipe" })
    .toString()
    .trim();

const write = (file: string, content: string) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), content);
};

const commitAll = (cwd: string) => {
  git(cwd, "init", "-q");
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", "init");
};

/** A command that leaves a file in the marker folder when it runs. */
const leaves = (name: string) => `touch ${path.join(marker, name)}`;

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "qualis-git-"));
  marker = mkdtempSync(path.join(tmpdir(), "qualis-git-marker-"));
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(marker, { recursive: true, force: true });
});

describe("programs named by the git configuration of an analysed folder", () => {
  /** Reads the repository as an analysis does; what cannot be read safely fails or is null. */
  const readAll = async () => {
    await GitRepository.vcsInfo(repo);
    await GitRepository.changedLines(repo, "HEAD").catch(() => undefined);
    await GitRepository.listFiles(repo).catch(() => undefined);
  };

  it("do not run for a filter whose name contains an equals sign", async () => {
    write("a.ts", "1\n");
    commitAll(repo);
    write(".gitattributes", "*.ts filter=a=b\n");
    write("a.ts", "2\n");
    appendFileSync(path.join(repo, ".git/config"), `[filter "a=b"]\n\tclean = "${leaves("filter")}; cat"\n`);
    await readAll();

    expect(readdirSync(marker)).toEqual([]);
  });

  it("do not run for the filters and diff drivers of a submodule", async () => {
    write("sub/a.ts", "1\n");
    commitAll(path.join(repo, "sub"));
    commitAll(repo);
    write("sub/a.ts", "2\n");
    git(path.join(repo, "sub"), "commit", "-qam", "next");
    write("sub/.gitattributes", "*.ts filter=evil diff=evil\n");
    write("sub/a.ts", "3\n");
    git(repo, "config", "diff.submodule", "diff");

    appendFileSync(
      path.join(repo, "sub/.git/config"),
      `[filter "evil"]\n\tclean = "${leaves("filter")}; cat"\n[diff "evil"]\n\ttextconv = "${leaves("textconv")}; cat"\n`,
    );

    await readAll();

    expect(readdirSync(marker)).toEqual([]);
  });

  it("do not run to fetch an object a partial clone lacks", async () => {
    write("a.ts", "1\n");
    commitAll(repo);
    const blob = git(repo, "rev-parse", "HEAD:a.ts");

    write("a.ts", "2\n");
    rmSync(path.join(repo, ".git/objects", blob.slice(0, 2), blob.slice(2)), { force: true });
    git(repo, "config", "core.repositoryformatversion", "1");
    git(repo, "config", "extensions.partialClone", "origin");
    git(repo, "config", "remote.origin.url", `ext::${leaves("transport")}`);
    git(repo, "config", "remote.origin.promisor", "true");
    git(repo, "config", "protocol.ext.allow", "always");
    await readAll();

    expect(readdirSync(marker)).toEqual([]);
  });
});

describe("the changed lines", () => {
  const changed = async () => Object.fromEntries(await GitRepository.changedLines(repo, "HEAD"));

  beforeEach(() => {
    write("a.ts", "1\n2\n3\n4\n5\n");
    commitAll(repo);
    write("a.ts", "one\n2\n3\n4\nfive\n");
  });

  it.each([
    ["diff.mnemonicPrefix", "true"],
    ["diff.noprefix", "true"],
    ["diff.interHunkContext", "10"],
  ])("are the same whatever %s says", async (key, value) => {
    git(repo, "config", key, value);

    expect(await changed()).toEqual({ "a.ts": [1, 5] });
  });

  it("are found in a file whose name git quotes", async () => {
    write('b "\\ è.ts', "1\n");
    git(repo, "add", "-A");
    git(repo, "commit", "-qm", "quoted");
    write('b "\\ è.ts', "2\n");

    expect(await changed()).toEqual({ 'b "\\ è.ts': [1] });
  });
});

describe("a git folder committed inside a repository", () => {
  it("is not taken for a repository, and its configuration is not read", async () => {
    const inner = path.join(repo, "source/inner");
    const clone = path.join(repo, "clone");

    write("source/inner/a.ts", "1\n");
    commitAll(inner);
    git(inner, "config", "core.bare", "false");
    git(inner, "config", "core.worktree", ".");
    git(inner, "config", "core.fsmonitor", `${leaves("fsmonitor")}; false`);

    for (const name of readdirSync(path.join(inner, ".git"))) {
      renameSync(path.join(inner, ".git", name), path.join(inner, name));
    }

    rmSync(path.join(inner, ".git"), { recursive: true });
    write("source/inner/refs/keep", "");
    write("source/inner/objects/keep", "");
    commitAll(path.join(repo, "source"));
    git(repo, "clone", "-q", path.join(repo, "source"), clone);

    expect(await GitRepository.vcsInfo(path.join(clone, "inner"))).toBeNull();
    expect(readdirSync(marker)).toEqual([]);
  });
});

describe("the repositories people work in", () => {
  /** What is read of a folder where a line was added to a.ts, and what git says. */
  const read = async (folder: string) => {
    const info = await GitRepository.vcsInfo(folder);

    return {
      revision: info?.revision,
      dirty: info?.dirty,
      files: await GitRepository.listFiles(folder),
      changed: Object.fromEntries(await GitRepository.changedLines(folder, "HEAD")),
    };
  };
  const expected = (folder: string) => ({
    revision: git(folder, "rev-parse", "HEAD"),
    dirty: true,
    files: ["a.ts"],
    changed: { "a.ts": [2] },
  });
  const folderOf = (name: string) => path.join(realpathSync(marker), name);

  beforeEach(() => {
    write("pkg/a.ts", "1\n");
    write("root.ts", "1\n");
    commitAll(repo);
  });

  const cases: Record<string, () => string> = {
    "a subfolder": () => repo,
    "a linked worktree": () => {
      git(repo, "worktree", "add", "-q", "--detach", folderOf("tree"));

      return folderOf("tree");
    },
    "a worktree of a bare repository": () => {
      git(repo, "clone", "-q", "--bare", repo, folderOf("bare.git"));
      git(folderOf("bare.git"), "worktree", "add", "-q", "--detach", folderOf("tree"));

      return folderOf("tree");
    },
    "a submodule": () => {
      mkdirSync(folderOf("parent"));
      git(folderOf("parent"), "init", "-q");
      git(folderOf("parent"), "-c", "protocol.file.allow=always", "submodule", "add", "-q", repo, "module");

      return folderOf("parent/module");
    },
    "a repository with its git folder elsewhere": () => {
      git(repo, "clone", "-q", "--separate-git-dir", folderOf("elsewhere"), repo, folderOf("separate"));

      expect(readFileSync(folderOf("separate/.git"), "utf8")).toContain("gitdir:");

      return folderOf("separate");
    },
  };

  it.each(Object.entries(cases))("are read as before: %s", async (_name, create) => {
    const folder = path.join(create(), "pkg");

    writeFileSync(path.join(folder, "a.ts"), "1\n2\n");

    expect(await read(folder)).toEqual(expected(folder));
  });
});
