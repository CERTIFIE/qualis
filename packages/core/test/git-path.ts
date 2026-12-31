import { findExecutable } from "@qualis/plugin-api";

/** The absolute path of git, which the tests that build repositories need. */
export function gitPath(): string {
  const git = findExecutable("git");

  if (git === undefined) {
    throw new Error("These tests need git in PATH");
  }

  return git;
}
