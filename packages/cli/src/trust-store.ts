import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { PluginContent } from "./plugin-content.js";
import type { TrustEntry } from "./trust-entry.js";
import type { TrustRequest } from "./trust-request.js";

/**
 * The answers to the trust question, kept in the user's own `qualis.config.json`, outside every repository: a
 * repository can never declare itself trusted. An answer holds while what would run stays the same; when the commands,
 * the plugins or their content, the builds or the content of an executable linter configuration change, the question is
 * asked again. It is asked every time when a plugin cannot be read whole.
 */
export class TrustStore {
  /** What the fingerprint covers; the answers given for an earlier format are asked again. */
  private static readonly FORMAT = 2;

  constructor(private readonly file: string = TrustStore.defaultFile()) {}

  /**
   * `$XDG_CONFIG_HOME/qualis`, `%APPDATA%\qualis` on Windows, otherwise `~/.config/qualis`. A folder that is empty or
   * relative is ignored: it would be looked up from the current folder, which can be the analysed project.
   */
  static defaultFile(
    env: NodeJS.ProcessEnv = process.env,
    platform: NodeJS.Platform = process.platform,
    home: string = homedir(),
  ): string {
    const { isAbsolute } = platform === "win32" ? path.win32 : path.posix;
    const candidates = [env["XDG_CONFIG_HOME"], platform === "win32" ? env["APPDATA"] : undefined];
    const base = candidates.find((dir) => dir !== undefined && isAbsolute(dir)) ?? path.join(home, ".config");

    return path.join(base, "qualis", "qualis.config.json");
  }

  /** The remembered answer for a folder, or null when there is none or what would run has changed since. */
  find(folder: string, requests: readonly TrustRequest[]): boolean | null {
    const entry = this.list().find((e) => e.path === TrustStore.realPath(folder));

    // Not computed without an answer to compare it with: it reads the plugins whole.
    return entry && entry.fingerprint === this.fingerprint(folder, requests) ? entry.trusted : null;
  }

  /** Remembers the answer for a folder, given for `fingerprint`, replacing an earlier one. */
  save(folder: string, fingerprint: string, trusted: boolean, now: Date = new Date()): void {
    const where = TrustStore.realPath(folder);
    const entry: TrustEntry = {
      path: where,
      trusted,
      date: now.toISOString(),
      fingerprint,
    };

    this.write([...this.list().filter((e) => e.path !== where), entry]);
  }

  /** Forgets the answer for a folder; false when there was none. */
  revoke(folder: string): boolean {
    const where = TrustStore.realPath(folder);
    const entries = this.list();
    const kept = entries.filter((e) => e.path !== where);

    if (kept.length === entries.length) {
      return false;
    }

    this.write(kept);

    return true;
  }

  /** Every remembered answer. */
  list(): TrustEntry[] {
    const trust = this.read()["trust"];

    return Array.isArray(trust) ? trust.filter((e): e is TrustEntry => TrustStore.isEntry(e)) : [];
  }

  /** The file as an object; empty when it is missing or not valid JSON. */
  private read(): Record<string, unknown> {
    try {
      const data: unknown = JSON.parse(readFileSync(this.file, "utf8"));

      return typeof data === "object" && data !== null && !Array.isArray(data) ? { ...data } : {};
    } catch {
      return {};
    }
  }

  /** Writes the answers, keeping the other settings of the file; only its owner can read it. */
  private write(entries: TrustEntry[]): void {
    mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    writeFileSync(this.file, `${JSON.stringify({ ...this.read(), trust: entries }, null, 2)}\n`, { mode: 0o600 });
    chmodSync(this.file, 0o600);
  }

  /**
   * What would run, with the content of the plugins and of the executable linter configurations, as a SHA-256; null when
   * a plugin cannot be read whole: then no answer can be remembered.
   */
  fingerprint(folder: string, requests: readonly TrustRequest[]): string | null {
    const hash = createHash("sha256").update(JSON.stringify([TrustStore.FORMAT, requests]));

    for (const request of requests) {
      for (const { files } of request.pluginCode ?? []) {
        const paths = files.map((file) => path.join(folder, request.project, file));
        const content = paths.length > 0 ? PluginContent.digest(folder, paths) : null;

        if (content === null) {
          return null;
        }

        hash.update(`\0${content}`);
      }

      for (const file of request.linters ?? []) {
        hash.update(`\0${request.project}/${file}\0`);
        hash.update(TrustStore.content(path.join(folder, request.project, file)));
      }
    }

    return hash.digest("hex");
  }

  private static content(file: string): string {
    try {
      return readFileSync(file, "utf8");
    } catch {
      return "";
    }
  }

  private static realPath(folder: string): string {
    try {
      return realpathSync(folder);
    } catch {
      return path.resolve(folder);
    }
  }

  private static isEntry(value: unknown): boolean {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const entry = new Map(Object.entries(value));

    return (
      typeof entry.get("path") === "string" &&
      typeof entry.get("trusted") === "boolean" &&
      typeof entry.get("date") === "string" &&
      typeof entry.get("fingerprint") === "string"
    );
  }
}
