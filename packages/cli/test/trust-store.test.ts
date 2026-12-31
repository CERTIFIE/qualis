import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ConfigError, ConfigResolver } from "@qualis/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TrustStore } from "../src/trust-store.js";

const loadConfig = ConfigResolver.load.bind(ConfigResolver);

let root: string;
let project: string;
let store: TrustStore;

const request = { project: "", commands: ["npm test"], plugins: [], linters: ["eslint.config.js"] };

/** Remembers an answer to the question about `request`. */
const save = (folder: string, trusted: boolean, now?: Date) =>
  store.save(folder, store.fingerprint(folder, [request]) ?? "", trusted, now);

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-trust-")));
  project = path.join(root, "project");
  mkdirSync(project);
  writeFileSync(path.join(project, "eslint.config.js"), "export default [];");
  store = new TrustStore(path.join(root, "config", "qualis", "qualis.config.json"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("TrustStore", () => {
  it("knows nothing of a project it was never told about", () => {
    expect(store.find(project, [request])).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it("remembers an answer while what would run stays the same", () => {
    save(project, true, new Date("2026-12-29T10:00:00Z"));

    expect(store.find(project, [request])).toBe(true);

    expect(store.list()).toEqual([
      { path: project, trusted: true, date: "2026-12-29T10:00:00.000Z", fingerprint: expect.any(String) as string },
    ]);
  });

  it("forgets the answer when the commands or a linter configuration change", () => {
    save(project, false);

    expect(store.find(project, [request])).toBe(false);
    expect(store.find(project, [{ ...request, commands: ["npm run evil"] }])).toBeNull();

    writeFileSync(path.join(project, "eslint.config.js"), "import './steal.js'; export default [];");

    expect(store.find(project, [request])).toBeNull();
  });

  it("finds a project by its real path, through a symbolic link", () => {
    const link = path.join(root, "link");

    symlinkSync(project, link, "dir");
    save(link, true);

    expect(store.find(project, [request])).toBe(true);
    expect(store.list()[0]?.path).toBe(project);
  });

  it("keeps one answer per project, and revokes it", () => {
    save(project, false);
    save(project, true);

    expect(store.list()).toHaveLength(1);
    expect(store.revoke(project)).toBe(true);
    expect(store.revoke(project)).toBe(false);
    expect(store.find(project, [request])).toBeNull();
  });

  it("keeps the other settings of the user's file", () => {
    const file = path.join(root, "config", "qualis", "qualis.config.json");

    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ other: 1 }));
    save(project, true);

    expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ other: 1, trust: [{ trusted: true }] });
  });

  it.skipIf(process.platform === "win32")("writes a file only its owner can read", () => {
    save(project, true);

    expect(statSync(path.join(root, "config", "qualis", "qualis.config.json")).mode & 0o077).toBe(0);
  });

  it("treats an unreadable file as empty", () => {
    const file = path.join(root, "config", "qualis", "qualis.config.json");

    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, "{ not json");

    expect(store.list()).toEqual([]);
    expect(store.find(project, [request])).toBeNull();
  });

  it("lives in the user's configuration folder", () => {
    expect(TrustStore.defaultFile({ XDG_CONFIG_HOME: "/x" }, "linux", "/home/u")).toBe(
      path.join("/x", "qualis", "qualis.config.json"),
    );

    expect(TrustStore.defaultFile({}, "darwin", "/Users/u")).toBe(
      path.join("/Users/u", ".config", "qualis", "qualis.config.json"),
    );

    expect(TrustStore.defaultFile({ APPDATA: "C:\\Users\\u\\AppData\\Roaming" }, "win32", "C:\\Users\\u")).toBe(
      path.join("C:\\Users\\u\\AppData\\Roaming", "qualis", "qualis.config.json"),
    );
  });

  it("ignores a folder of the environment that is empty or relative: it would be inside the analysed project", () => {
    const own = path.join("/home/u", ".config", "qualis", "qualis.config.json");

    expect(TrustStore.defaultFile({ XDG_CONFIG_HOME: "" }, "linux", "/home/u")).toBe(own);
    expect(TrustStore.defaultFile({ XDG_CONFIG_HOME: "config" }, "linux", "/home/u")).toBe(own);
    expect(TrustStore.defaultFile({ APPDATA: "" }, "win32", "/home/u")).toBe(own);
  });

  it("is never read from the analysed project: a trust key there is an invalid configuration", () => {
    writeFileSync(
      path.join(project, "qualis.config.json"),
      JSON.stringify({ trust: [{ path: project, trusted: true }] }),
    );

    expect(() => loadConfig(project)).toThrow(ConfigError);
  });
});
