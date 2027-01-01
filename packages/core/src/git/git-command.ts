import { execFile } from "node:child_process";
import { devNull } from "node:os";
import { findExecutable } from "@qualis/plugin-api";

/**
 * Runs git on the analysed folder. The folder is not trusted, and neither is its .git/config: a downloaded archive or
 * a shared work tree can set keys that make git run commands (core.fsmonitor, filter drivers, diff drivers, hooks,
 * the transport of a partial clone). Every git call overrides them on the command line, which takes precedence over
 * every configuration file, and fetches nothing.
 */
export class GitCommand {
  private static readonly MAX_BUFFER = 256 * 1024 * 1024;

  /** Configuration that never lets git run a program while Qualis reads the repository. */
  private static readonly SAFE_CONFIG = [
    "core.quotepath=off",
    "core.fsmonitor=false",
    `core.hooksPath=${devNull}`,
    "core.pager=cat",
    "diff.external=",
    "protocol.allow=never",
    // A folder of the project laid out as a git folder is not taken for a repository (git 2.38 or later).
    "safe.bareRepository=explicit",
  ];

  /** Keys of drivers that run a command: filter.<name>.clean|smudge|process, diff.<name>.textconv|command, merge.<name>.driver. */
  private static readonly DRIVER_KEYS =
    "^(filter\\..+\\.(clean|smudge|process)|diff\\..+\\.(textconv|command)|merge\\..+\\.driver)$";

  /**
   * No transport is allowed, whatever `protocol.<name>.allow` says, and an object a partial clone lacks is not fetched:
   * a remote can name a command (`ext::…`, `uploadpack`).
   */
  private static readonly SAFE_ENV = {
    GIT_TERMINAL_PROMPT: "0",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_ALLOW_PROTOCOL: "",
    GIT_NO_LAZY_FETCH: "1",
  };

  /** The driver overrides of each folder, read once. */
  private static readonly driverOverrides = new Map<string, Promise<string[]>>();

  /** Runs git in `cwd` with a configuration that runs no program of the repository; resolves stdout, rejects on non-zero exit. */
  static async run(cwd: string, args: string[]): Promise<string> {
    const safe = GitCommand.SAFE_CONFIG.flatMap((c) => ["-c", c]);

    return GitCommand.exec(cwd, [...safe, ...(await GitCommand.neutralizedDrivers(cwd)), ...args]);
  }

  /** The trimmed output of a git command; null when it fails. */
  static async tryRun(cwd: string, args: string[]): Promise<string | null> {
    try {
      return (await GitCommand.run(cwd, args)).trim();
    } catch {
      return null;
    }
  }

  /** Runs git as `run` does, with `input` on its standard input; resolves the bytes it writes. */
  static async runWithInput(cwd: string, args: string[], input: string): Promise<Buffer> {
    const safe = GitCommand.SAFE_CONFIG.flatMap((c) => ["-c", c]);

    return GitCommand.execBytes(cwd, [...safe, ...(await GitCommand.neutralizedDrivers(cwd)), ...args], input);
  }

  private static async exec(cwd: string, args: string[]): Promise<string> {
    return (await GitCommand.execBytes(cwd, args)).toString("utf8");
  }

  private static execBytes(cwd: string, args: string[], input = ""): Promise<Buffer> {
    const git = findExecutable("git");

    if (git === undefined) {
      return Promise.reject(new Error("git was not found in the folders of PATH"));
    }

    return new Promise((resolve, reject) => {
      const child = execFile(
        git,
        args,
        {
          cwd,
          maxBuffer: GitCommand.MAX_BUFFER,
          encoding: "buffer",
          env: { ...process.env, ...GitCommand.SAFE_ENV },
        },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(stderr.toString("utf8").trim() || error.message));
          } else {
            resolve(stdout);
          }
        },
      );

      // git may end without reading all its input: the callback above tells how it ended.
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(input);
    });
  }

  /** `-c <key>=` for every command driver the repository configures, so that git runs none of them. */
  private static neutralizedDrivers(cwd: string): Promise<string[]> {
    const known = GitCommand.driverOverrides.get(cwd);

    if (known) {
      return known;
    }

    // Reading the configuration runs nothing; the keys found are then emptied on every call.
    const overrides = GitCommand.exec(cwd, [
      "config",
      "--null",
      "--includes",
      "--name-only",
      "--get-regexp",
      GitCommand.DRIVER_KEYS,
    ])
      .then((out) => out.split("\0").filter(Boolean))
      .catch(() => [])
      .then((keys: string[]) => keys.flatMap((key) => GitCommand.emptied(key)));

    GitCommand.driverOverrides.set(cwd, overrides);

    return overrides;
  }

  /** The option that empties a key. `-c` ends the key at its first `=`: a key that contains one cannot be emptied. */
  private static emptied(key: string): string[] {
    if (key.includes("=")) {
      throw new Error(`git is not run: its configuration names a driver that cannot be turned off (${key})`);
    }

    return ["-c", `${key}=`];
  }
}
