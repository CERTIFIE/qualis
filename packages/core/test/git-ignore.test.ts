import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GitIgnore } from "../src/git/git-ignore.js";
import { gitPath } from "./git-path.js";

let repo: string;
let file: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-ignore-")));
  file = path.join(repo, ".gitignore");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

const init = () => execFileSync(gitPath(), ["init", "-q", repo]);

describe("GitIgnore", () => {
  it.each([
    ["", ".qualis/\n"],
    ["dist/\n", "dist/\n.qualis/\n"],
    ["dist/", "dist/\n.qualis/\n"],
    ["a\r\nb\r\n", "a\r\nb\r\n.qualis/\r\n"],
    ["# .qualis/\n.qualis.json\n", "# .qualis/\n.qualis.json\n.qualis/\n"],
  ])("adds the folder after what is there: %j", async (before, after) => {
    init();
    writeFileSync(file, before);

    expect(await GitIgnore.addResults(repo)).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(after);
    expect(await GitIgnore.addResults(repo)).toBe(false);
  });

  it.each([".qualis\n", "/.qualis/\n", "**/.qualis/**\n", ".*\n", ".qualis/history/\n", "!.qualis/\n"])(
    "leaves a file that already decides alone: %j",
    async (content) => {
      init();
      writeFileSync(file, content);

      expect(await GitIgnore.addResults(repo)).toBe(false);
      expect(readFileSync(file, "utf8")).toBe(content);
    },
  );

  it("follows the .gitignore of the folders above", async () => {
    const project = path.join(repo, "packages/a");

    init();
    mkdirSync(project, { recursive: true });
    writeFileSync(file, ".qualis/\n");

    expect(await GitIgnore.addResults(project)).toBe(false);
    expect(existsSync(path.join(project, ".gitignore"))).toBe(false);
  });

  it("writes nothing outside a git repository, nor through a link", async () => {
    expect(await GitIgnore.addResults(repo)).toBe(false);
    expect(existsSync(file)).toBe(false);

    const target = path.join(repo, "other.txt");

    init();
    writeFileSync(target, "text\n");
    symlinkSync(target, file);
    expect(await GitIgnore.addResults(repo)).toBe(false);
    expect(readFileSync(target, "utf8")).toBe("text\n");
  });
});
