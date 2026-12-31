import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { vi } from "vitest";
import type { QualisConfig, Report, SolutionIndex } from "@qualis/schema";
import { Cli } from "../src/cli.js";
import { ExitCodes } from "../src/exit-codes.js";

// What the tests of the command line share: they run the commands through `main` and read what these print and write.

export const main = (args: string[]) => Cli.main(args);
export const EXIT = ExitCodes;

const roots: string[] = [];

// The answers to the trust question go to a folder of the tests, never to the configuration of who runs them.
process.env["XDG_CONFIG_HOME"] = tempDir("qualis-home-");

/** A new temporary folder, deleted by `removeTempDirs`. */
export function tempDir(prefix = "qualis-cli-"): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));

  roots.push(dir);

  return dir;
}

export function removeTempDirs(): void {
  for (const dir of roots.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function write(root: string, file: string, content: string | object): string {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));

  return full;
}

export const readReport = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Report;
export const readConfig = (file: string) => JSON.parse(readFileSync(file, "utf8")) as QualisConfig;
export const readIndex = (file: string) => JSON.parse(readFileSync(file, "utf8")) as SolutionIndex;

/** What a run printed, and its exit code. */
interface Run {
  code: number;
  out: string;
  err: string;
}

/** Runs `qualis` with the arguments, in a folder when one is given. */
export async function run(args: string[], cwd?: string): Promise<Run> {
  const before = process.cwd();
  let out = "";
  let err = "";
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    out += String(chunk);

    return true;
  });
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    err += String(chunk);

    return true;
  });

  try {
    if (cwd !== undefined) {
      process.chdir(cwd);
    }

    const code = await main(args);

    return { code, out, err };
  } finally {
    process.chdir(before);
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

/** Runs `qualis` as on a terminal, outside CI, where a person types these lines. */
export async function runOnTerminal(args: string[], typed: string[], cwd?: string): Promise<Run> {
  const input = new PassThrough();
  const ci = process.env["CI"];
  const saved = {
    stdin: Object.getOwnPropertyDescriptor(process, "stdin"),
    out: Object.getOwnPropertyDescriptor(process.stdout, "isTTY"),
    err: Object.getOwnPropertyDescriptor(process.stderr, "isTTY"),
  };

  Object.defineProperty(process, "stdin", { value: Object.assign(input, { isTTY: true }), configurable: true });
  Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true });
  Object.defineProperty(process.stderr, "isTTY", { value: true, configurable: true });
  process.env["CI"] = "";
  input.end(typed.map((line) => `${line}\n`).join(""));

  try {
    return await run(args, cwd);
  } finally {
    if (ci === undefined) {
      delete process.env["CI"];
    } else {
      process.env["CI"] = ci;
    }

    restore(process, "stdin", saved.stdin);
    restore(process.stdout, "isTTY", saved.out);
    restore(process.stderr, "isTTY", saved.err);
  }
}

function restore(target: object, name: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) {
    Object.defineProperty(target, name, descriptor);
  } else {
    Reflect.deleteProperty(target, name);
  }
}
