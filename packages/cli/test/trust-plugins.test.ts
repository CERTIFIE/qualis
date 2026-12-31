// The answer to the trust question holds for the code the person was asked about: the plugins of the project included.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConfigResolver } from "@qualis/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TrustStore } from "../src/trust-store.js";
import { Trust } from "../src/trust.js";
import type { TrustRequest } from "../src/trust-request.js";

const CLI_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const canSymlink = process.platform !== "win32";

let root: string;
let project: string;
let store: TrustStore;

const write = (file: string, content: string, base = project) => {
  mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
  writeFileSync(path.join(base, file), content);
};

/** What the project asks to run with these plugins in its configuration. */
const requests = (...plugins: unknown[]): TrustRequest[] => {
  write("qualis.config.json", JSON.stringify({ plugins, tests: { run: "npm test" } }));
  const request = Trust.request("", ConfigResolver.load(project), {
    resolveFrom: [CLI_DIR],
    commandsOverridden: false,
  });

  return request ? [request] : [];
};

const prompt = (answer: string, written: string[] = [], onAsk: () => void = () => undefined) => ({
  ask: () => {
    onAsk();

    return Promise.resolve(answer);
  },
  write: (text: string) => void written.push(text),
  close: () => undefined,
});

/** Answers yes to the question about the plugins. */
const trust = async (asked: TrustRequest[], written: string[] = []) =>
  Trust.decide(asked, {
    flag: false,
    interactive: true,
    prompt: () => prompt("y", written),
    memory: { folder: project, store },
    notice: () => undefined,
  });

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-trust-plugins-")));
  project = path.join(root, "project");
  store = new TrustStore(path.join(root, "config", "qualis.config.json"));
  write("package.json", "{}");
  write("tools/plugin.js", 'import "./helper.js";\nimport { x } from "lib";\nimport "../shared/common.js";\n');
  write("tools/helper.js", "export {};");
  write("tools/rules/loaded-by-name.js", "export {};");
  write("shared/common.js", "export {};");
  write("node_modules/lib/package.json", '{ "main": "index.js" }');
  write("node_modules/lib/index.js", 'require("deep");');
  write("node_modules/deep/index.js", "");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("a remembered yes for a plugin of the project", () => {
  const plugin = { module: "./tools/plugin.js" };

  it("holds while its code stays the same, whatever else changes", async () => {
    expect(await trust(requests(plugin))).toBe(true);

    write("src/app.ts", "export const a = 1;");

    expect(store.find(project, requests(plugin))).toBe(true);
  });

  it.each([
    ["the plugin itself", "tools/plugin.js"],
    ["a file it imports", "tools/helper.js"],
    ["a file of its folder that it can load by a computed name", "tools/rules/loaded-by-name.js"],
    ["a new file of its folder", "tools/rules/new.js"],
    ["a file it imports from another folder", "shared/common.js"],
    ["a package it imports", "node_modules/lib/index.js"],
    ["a package of that package", "node_modules/deep/index.js"],
  ])("ends when %s changes", async (_what, file) => {
    await trust(requests(plugin));
    write(file, "/* changed */");

    expect(store.find(project, requests(plugin))).toBeNull();
  });

  it("covers the whole package of the plugin", async () => {
    write("tools/pack/package.json", "{}");
    write("tools/pack/dist/index.js", "");
    write("tools/pack/lib/other.js", "");
    const asked = requests({ module: "./tools/pack/dist/index.js" });

    await trust(asked);
    write("tools/pack/lib/other.js", "/* changed */");

    expect(store.find(project, asked)).toBeNull();
  });

  it("covers the files of a command, and shows its environment and its folder", async () => {
    write("tools/plugin.py", "print(1)");
    const asked = requests({ command: "python3", args: ["plugin.py"], cwd: "tools", env: { MODE: "x" } });
    const written: string[] = [];

    await trust(asked, written);

    expect(written.join("")).toContain('MODE="x" "python3" "plugin.py" (in "tools")');
    expect(store.find(project, asked)).toBe(true);
    write("tools/helper.py", "print(2)");
    expect(store.find(project, asked)).toBeNull();
  });

  it("covers the project's own copy of a bundled plugin, which a trusted project loads first", async () => {
    write("node_modules/@qualis/plugin-csharp/package.json", '{ "main": "index.js" }');
    write("node_modules/@qualis/plugin-csharp/index.js", "");
    const asked = requests("@qualis/plugin-csharp", "@qualis/plugin-typescript");

    expect(asked[0]?.plugins).toEqual([]);
    expect(asked[0]?.pluginCode).toHaveLength(1);
    await trust(asked);
    write("node_modules/@qualis/plugin-csharp/index.js", "/* changed */");

    expect(store.find(project, asked)).toBeNull();
  });
});

describe("a plugin that cannot be read whole", () => {
  const ASKED_EACH_TIME = { trusted: true, said: true, remembered: null, entries: [] };

  /** Answers the question: whether it says that the answer is not remembered, and what is remembered. */
  const answered = async (asked: TrustRequest[]) => {
    const written: string[] = [];
    const trusted = await trust(asked, written);

    return {
      trusted,
      said: written.join("").includes("The answer is not remembered"),
      remembered: store.find(project, asked),
      entries: store.list(),
    };
  };

  it.each([
    ["is a command that names no file", { command: "python3", args: ["-m", "plugin"] }],
    ["is not there", { module: "./tools/gone.js" }],
    ["is outside the project", { module: "../outside.js" }],
  ])("is asked about every time: it %s", async (_what, plugin) => {
    write("outside.js", "", root);

    expect(await answered(requests(plugin))).toEqual(ASKED_EACH_TIME);
  });

  it.each([
    ["a file outside the project", 'import "../../outside.js";'],
    ["an absolute path", `import "${fileURLToPath(import.meta.url)}";`],
    ["a file URL", `import "${import.meta.url}";`],
    ["a package installed above the project", 'import "above";'],
  ])("is asked about every time: it imports %s", async (_what, code) => {
    write("outside.js", "", root);
    write("node_modules/above/index.js", "", root);
    write("tools/plugin.js", code);

    expect(await answered(requests({ module: "./tools/plugin.js" }))).toEqual(ASKED_EACH_TIME);
  });

  it.skipIf(!canSymlink)("is asked about every time: a link of its folder leaves the project", async () => {
    write("outside/code.js", "", root);
    symlinkSync(path.join(root, "outside"), path.join(project, "tools/linked"), "dir");

    expect(await answered(requests({ module: "./tools/plugin.js" }))).toEqual(ASKED_EACH_TIME);
  });

  it("is not trusted where nobody can answer", async () => {
    const asked = requests({ command: "python3", args: ["-m", "plugin"] });

    await trust(asked);

    expect(await Trust.decide(asked, { flag: false, interactive: false, memory: { folder: project, store } })).toBe(
      false,
    );
  });
});

describe("an answer remembered before the plugins were read", () => {
  it("is asked again once", async () => {
    const asked = requests({ module: "./tools/plugin.js" });
    const { pluginCode, ...before } = asked[0] ?? { project: "", commands: [], plugins: [] };

    expect(pluginCode).toHaveLength(1);

    store.save(
      project,
      createHash("sha256")
        .update(JSON.stringify([before]))
        .digest("hex"),
      true,
    );

    expect(store.find(project, asked)).toBeNull();
    expect(await trust(asked)).toBe(true);
    expect(store.find(project, asked)).toBe(true);
  });
});

describe("links inside the project", () => {
  it.skipIf(!canSymlink)("are followed, and count when they are pointed elsewhere", async () => {
    write("a/code.js", "");
    write("b/code.js", "");
    const link = path.join(project, "tools/linked");
    const asked = requests({ module: "./tools/plugin.js" });

    symlinkSync("../a", link, "dir");
    await trust(asked);

    expect(store.find(project, asked)).toBe(true);

    unlinkSync(link);
    symlinkSync("../b", link, "dir");
    expect(store.find(project, asked)).toBeNull();
  });
});

describe("a plugin that changes while the question is open", () => {
  it("is not trusted by the answer", async () => {
    const asked = requests({ module: "./tools/plugin.js" });
    const notices: string[] = [];
    const change = () => write("tools/helper.js", "/* changed */");

    expect(
      await Trust.decide(asked, {
        flag: false,
        interactive: true,
        prompt: () => prompt("y", [], change),
        memory: { folder: project, store },
        notice: (text) => void notices.push(text),
      }),
    ).toBe(false);

    expect(notices.join("")).toContain("changed while the question was open");
    expect(store.list()).toEqual([]);
  });
});
