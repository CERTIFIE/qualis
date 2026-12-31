import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gitPath } from "./git-path.js";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "../../..");
/** The CLI package depends on the bundled plugins, so they resolve from there. */
export const CLI_DIR = path.join(repoRoot, "packages/cli");

export const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@t",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@t",
};
export const git = (cwd: string, ...args: string[]) =>
  execFileSync(gitPath(), args, { cwd, env, stdio: "pipe" }).toString();

export function write(root: string, file: string, content: string) {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

export const shared = Array.from(
  { length: 14 },
  (_, i) => `  total += values[${i}] * weights[${i}] + offsets[${i}];`,
).join("\n");
