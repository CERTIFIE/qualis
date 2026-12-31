import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** The stand-ins of the tests are shell scripts. */
export const NO_SHELL = process.platform === "win32";

export interface ScriptRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

/**
 * A temporary folder laid out like a checkout, with a copy of the scripts under test: they work on the checkout they
 * are in, so nothing of this repository is written. The commands they start are stand-ins (`command`): no package is
 * published, no registry is contacted.
 */
export class FakeCheckout {
  readonly root = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-script-")));
  readonly bin = path.join(this.root, ".fake-bin");

  constructor(...scripts: string[]) {
    mkdirSync(this.bin);

    for (const script of scripts) {
      cpSync(path.join(REPOSITORY, script), path.join(this.root, script), { recursive: true });
    }
  }

  file(name: string): string {
    return path.join(this.root, name);
  }

  has(name: string): boolean {
    return existsSync(this.file(name));
  }

  read(name: string): string {
    return readFileSync(this.file(name), "utf8");
  }

  json(name: string): Record<string, unknown> {
    return JSON.parse(this.read(name)) as Record<string, unknown>;
  }

  write(name: string, content: string | object): void {
    mkdirSync(path.dirname(this.file(name)), { recursive: true });
    writeFileSync(this.file(name), typeof content === "string" ? content : JSON.stringify(content));
  }

  delete(name: string): void {
    rmSync(this.file(name), { recursive: true });
  }

  /** Puts a stand-in for a command first in the PATH of the scripts: the body of a shell script. */
  command(name: string, body: string): void {
    const file = path.join(this.bin, name);

    writeFileSync(file, `#!/bin/sh\n${body}\n`);
    chmodSync(file, 0o755);
  }

  /** Runs a script; `path` is its whole PATH after the stand-ins. */
  run(script: string, args: string[] = [], env: NodeJS.ProcessEnv = {}, searchPath = "/usr/bin:/bin"): ScriptRun {
    const { status, stdout, stderr } = spawnSync(process.execPath, [this.file(script), ...args], {
      cwd: this.root,
      encoding: "utf8",
      env: { PATH: `${this.bin}:${searchPath}`, ...env },
    });

    return { status, stdout, stderr };
  }

  remove(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}
