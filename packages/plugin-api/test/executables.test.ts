import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { findExecutable } from "../src/executables.js";

const root = mkdtempSync(path.join(tmpdir(), "qualis-exe-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

const windows = process.platform === "win32";

/** Writes an executable program `name` in `dir` and returns its path. */
function program(dir: string, name: string): string {
  mkdirSync(dir, { recursive: true });

  const file = path.join(dir, windows ? `${name}.EXE` : name);

  writeFileSync(file, "");
  chmodSync(file, 0o755);

  return file;
}

describe("findExecutable", () => {
  it("finds a program in an absolute folder of PATH", () => {
    const file = program(path.join(root, "bin"), "tool-a");

    expect(findExecutable("tool-a", { PATH: path.join(root, "bin"), PATHEXT: ".EXE" })).toBe(file);
  });

  it("never searches the current folder, also through an empty or relative entry of PATH", () => {
    program(path.join(root, "relative"), "tool-b");
    const cwd = process.cwd();

    process.chdir(root);

    try {
      const env = { PATH: ["", ".", "relative"].join(path.delimiter), PATHEXT: ".EXE" };

      expect(findExecutable("tool-b", env)).toBeUndefined();
    } finally {
      process.chdir(cwd);
    }
  });

  it("returns undefined for a program that is nowhere, instead of its bare name", () => {
    expect(findExecutable("qualis-missing-tool", { PATH: path.join(root, "bin"), PATHEXT: ".EXE" })).toBeUndefined();
  });

  it.skipIf(windows)("skips a file that is not executable", () => {
    const dir = path.join(root, "plain");

    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "tool-c"), "");
    chmodSync(path.join(dir, "tool-c"), 0o644);

    expect(findExecutable("tool-c", { PATH: dir })).toBeUndefined();
  });

  it("remembers a program once found", () => {
    const file = program(path.join(root, "cached"), "tool-d");

    expect(findExecutable("tool-d", { PATH: path.join(root, "cached"), PATHEXT: ".EXE" })).toBe(file);
    expect(findExecutable("tool-d", { PATH: "", PATHEXT: ".EXE" })).toBe(file);
  });
});
