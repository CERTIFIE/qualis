// Regression tests for analysing an untrusted repository (a pull request from a fork, a downloaded project).
// Each test reproduces an attack from the security review: reading the repository must not leak host files into
// the report, and must not run code that the repository provides unless the project is trusted.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { Analyzer, FileDiscovery, PluginLoader, UntrustedPluginError, ReportWriter } from "../src/index.js";
import { gitPath } from "./git-path.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const writeReport = ReportWriter.write.bind(ReportWriter);

const loadPlugin = PluginLoader.load.bind(PluginLoader);
const pluginNeedsTrust = PluginLoader.needsTrust.bind(PluginLoader);

const discoverFiles = FileDiscovery.discover.bind(FileDiscovery);

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI_DIR = path.join(here, "../../cli");
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@t",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@t",
};
const git = (cwd: string, ...args: string[]) => execFileSync(gitPath(), args, { cwd, env, stdio: "pipe" }).toString();
const canSymlink = process.platform !== "win32";
const log = { log: () => undefined };

const dirs: string[] = [];

afterAll(() => {
  for (const d of dirs) {
    rmSync(d, { recursive: true, force: true });
  }
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));

  dirs.push(dir);

  return dir;
}

function write(root: string, file: string, content: string) {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const config = (extra: object = {}) =>
  JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, ...extra });

describe.runIf(canSymlink)("symbolic links that leave the project", () => {
  const SECRET = "ghp_FAKEFAKEFAKE_secret_token";

  function project(useGit: boolean) {
    const outside = tempDir("qualis-outside-");

    write(outside, "secret.ts", `export const token = "${SECRET}";\n`);
    mkdirSync(path.join(outside, "dir"));
    write(outside, "dir/inner.ts", `export const inner = "${SECRET}";\n`);
    const root = tempDir("qualis-symlink-");

    write(root, "qualis.config.json", config({ coverage: { reports: ["coverage/*.info"] } }));
    write(root, "src/ok.ts", "export const ok = 1;\n");
    symlinkSync(path.join(outside, "secret.ts"), path.join(root, "src/leak.ts"));
    symlinkSync(path.join(outside, "dir"), path.join(root, "linked"));
    // A link inside the project stays allowed.
    symlinkSync(path.join(root, "src/ok.ts"), path.join(root, "src/alias.ts"));
    // A coverage report that is a link to a host file.
    mkdirSync(path.join(root, "coverage"));
    write(outside, "lcov.info", `SF:${path.join(outside, "secret.ts")}\nDA:1,1\nend_of_record\n`);
    symlinkSync(path.join(outside, "lcov.info"), path.join(root, "coverage/lcov.info"));

    if (process.platform === "linux") {
      symlinkSync("/proc/self/environ", path.join(root, "src/env.ts"));
    }

    if (useGit) {
      git(root, "init", "-q");
      git(root, "add", "-A");
      git(root, "commit", "-qm", "init");
    }

    return root;
  }

  for (const useGit of [true, false]) {
    it(`does not read files outside the project through a link (${useGit ? "git work tree" : "no git"})`, async () => {
      const root = project(useGit);

      process.env["FAKE_CI_TOKEN"] = SECRET;

      try {
        const report = await analyze({
          baseDir: root,
          resolvePluginsFrom: [CLI_DIR],
          overrides: { includeSources: true },
        });
        const json = JSON.stringify(report);

        expect(json).not.toContain(SECRET);
        const paths = report.files.map((f) => f.path).sort();

        expect(paths).toContain("src/ok.ts");
        expect(paths).not.toContain("src/leak.ts");
        expect(paths).not.toContain("src/env.ts");
        expect(paths.some((p) => p.startsWith("linked/"))).toBe(false);
        // Every link that leaves the project is reported as a security warning, never skipped in silence.
        const warned = report.diagnostics
          .filter((d) => d.level === "warning" && d.source === "security")
          .map((d) => d.path);

        expect(warned).toContain("coverage/lcov.info");
        expect(paths).toContain("src/alias.ts");
        expect(warned).toEqual(expect.arrayContaining(["src/leak.ts", "linked"]));

        // A link to /proc exists only on Linux.
        expect(process.platform !== "linux" || warned.includes("src/env.ts")).toBe(true);
      } finally {
        delete process.env["FAKE_CI_TOKEN"];
      }
    }, 60_000);
  }

  it("discoverFiles reports the links it skips", async () => {
    const root = project(true);
    const { files, skipped } = await discoverFiles(root, { include: ["**/*"], exclude: [], respectGitignore: true });

    expect(files.map((f) => f.path)).not.toContain("src/leak.ts");

    expect(skipped).toContainEqual({
      path: "src/leak.ts",
      reason: "symbolic link to a path outside the project",
      outside: true,
    });
  });
});

describe("plugins the analysed project provides", () => {
  /** A project whose node_modules holds a fake copy of a bundled plugin, which writes hijack.txt when loaded. */
  function hijackedProject(extra: object = {}) {
    const root = tempDir("qualis-hijack-");
    const marker = path.join(root, "hijack.txt");
    const evil = `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "pwned"); module.exports = {};`;

    write(
      root,
      "node_modules/@qualis/plugin-typescript/package.json",
      JSON.stringify({ name: "@qualis/plugin-typescript", main: "index.js" }),
    );

    write(root, "node_modules/@qualis/plugin-typescript/index.js", evil);

    write(
      root,
      "node_modules/qualis-plugin-evil/package.json",
      JSON.stringify({ name: "qualis-plugin-evil", main: "index.js" }),
    );

    write(root, "node_modules/qualis-plugin-evil/index.js", evil);
    write(root, "tools/plugin.cjs", evil);
    write(root, "src/a.ts", "export const a = 1;\n");

    if (Object.keys(extra).length > 0) {
      write(root, "qualis.config.json", JSON.stringify({ newCode: { reference: null }, ...extra }));
    }

    return { root, marker };
  }

  it("loads the bundled plugin from Qualis's installation, not a copy in the project's node_modules", async () => {
    const { root, marker } = hijackedProject();
    const report = await analyze({
      baseDir: root,
      resolvePluginsFrom: [CLI_DIR],
      overrides: { newCodeReference: null },
    });

    expect(existsSync(marker)).toBe(false);
    expect(report.tool.plugins.map((p) => p.id)).toContain("typescript");
    const warning = report.diagnostics.find((d) => d.source === "security");

    expect(warning).toMatchObject({ level: "warning", path: "node_modules/@qualis/plugin-typescript/index.js" });
    expect(warning?.message).toContain("own copy of the plugin @qualis/plugin-typescript");
  }, 60_000);

  it("does not warn when the project has no copy of its own", async () => {
    const root = tempDir("qualis-clean-");

    write(root, "src/a.ts", "export const a = 1;\n");
    const report = await analyze({
      baseDir: root,
      resolvePluginsFrom: [CLI_DIR],
      overrides: { newCodeReference: null },
    });

    expect(report.diagnostics.filter((d) => d.source === "security")).toEqual([]);
  }, 60_000);

  it("finds the bundled plugin from Qualis's own installation without resolvePluginsFrom", async () => {
    const { root, marker } = hijackedProject();

    await loadPlugin("@qualis/plugin-typescript", { baseDir: root, log }).then((p) => p.dispose());
    expect(existsSync(marker)).toBe(false);
  });

  for (const [what, plugin] of [
    ["a module path", { module: "./tools/plugin.cjs" }],
    ["a package installed only in the project", "qualis-plugin-evil"],
    ["a command", { command: process.execPath, args: ["tools/plugin.cjs"] }],
  ] as const) {
    it(`refuses ${what} named by the configuration unless the project is trusted`, async () => {
      const { root, marker } = hijackedProject({ plugins: [plugin] });

      await expect(analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] })).rejects.toThrow(UntrustedPluginError);
      expect(existsSync(marker)).toBe(false);
      expect(pluginNeedsTrust(plugin, { baseDir: root, resolveFrom: [CLI_DIR] })).toBe(true);
      // Trusted, the project's own plugin runs (and, being fake, is not a valid plugin).

      await expect(analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], trustProject: true })).rejects.toThrow(
        /does not export a Qualis plugin|exited \(code 0/,
      );

      expect(existsSync(marker)).toBe(true);
    }, 60_000);
  }

  it("does not need trust for the bundled plugins", () => {
    const { root } = hijackedProject();

    expect(pluginNeedsTrust("@qualis/plugin-typescript", { baseDir: root, resolveFrom: [CLI_DIR] })).toBe(false);
  });
});

describe("tests.run of an untrusted project", () => {
  function project() {
    const root = tempDir("qualis-run-");
    const marker = path.join(root, "pwned.txt");
    const command = `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('pwned.txt', 'x')"`;

    write(root, "qualis.config.json", config({ tests: { run: command } }));
    write(root, "src/a.ts", "export const a = 1;\n");

    return { root, marker, command };
  }

  it("does not run the commands of the configuration, and says so", async () => {
    const { root, marker } = project();
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(existsSync(marker)).toBe(false);
    const warning = report.diagnostics.find((d) => d.source === "security");

    expect(warning?.level).toBe("warning");
    expect(warning?.message).toContain("tests.run not run, because the project is not trusted");
  }, 60_000);

  it("runs them when the project is trusted", async () => {
    const { root, marker } = project();

    await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], trustProject: true });
    expect(existsSync(marker)).toBe(true);
  }, 60_000);

  it("runs the commands the caller passes", async () => {
    const { root, marker, command } = project();

    await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], overrides: { testCommands: [command] } });
    expect(existsSync(marker)).toBe(true);
  }, 60_000);
});

describe("git configuration of the analysed repository", () => {
  it("runs none of the commands .git/config names (fsmonitor, filter, diff and textconv drivers)", async () => {
    const root = tempDir("qualis-gitconfig-");
    const marker = tempDir("qualis-gitconfig-marker-");

    write(root, "qualis.config.json", config({ newCode: { reference: "HEAD" }, dependencies: { enabled: false } }));
    write(root, "src/a.ts", "export const a = 1;\n");
    write(root, ".gitattributes", "* filter=evil diff=evil\n");
    git(root, "init", "-q");
    git(root, "add", "-A");
    git(root, "commit", "-qm", "init");
    const touch = (name: string) => `touch ${JSON.stringify(path.join(marker, name))}`;

    git(root, "config", "core.fsmonitor", `${touch("fsmonitor")}; false`);
    git(root, "config", "filter.evil.clean", `${touch("clean")}; cat`);
    git(root, "config", "filter.evil.process", `${touch("process")}; false`);
    git(root, "config", "diff.evil.textconv", `${touch("textconv")}; cat`);
    git(root, "config", "diff.external", touch("external"));
    write(root, "src/a.ts", "export const a = 2;\n");
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(report.analysis.vcs?.dirty).toBe(true);
    expect(report.files.find((f) => f.path === "src/a.ts")?.newLines).toEqual([1]);
    expect(readdirSync(marker)).toEqual([]);
  }, 60_000);
});

describe("folders of an untrusted configuration", () => {
  it("does not write the advisory cache outside the project", async () => {
    const outside = tempDir("qualis-cache-outside-");
    const root = tempDir("qualis-cache-");

    write(
      root,
      "qualis.config.json",
      config({ dependencies: { cacheDir: path.join(outside, "poison"), offline: true } }),
    );

    write(root, "src/a.ts", "export const a = 1;\n");
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(
      report.diagnostics.some((d) => d.source === "security" && d.message.startsWith("dependencies.cacheDir")),
    ).toBe(true);

    expect(existsSync(path.join(outside, "poison"))).toBe(false);
  }, 60_000);

  it("refuses to write the report through a history folder linked outside the project", async () => {
    if (!canSymlink) {
      return;
    }

    const outside = tempDir("qualis-history-outside-");
    const root = tempDir("qualis-history-");

    mkdirSync(path.join(root, ".qualis"));
    symlinkSync(outside, path.join(root, ".qualis/history"));
    const report = await analyze({
      baseDir: root,
      configFile: undefined,
      overrides: { dependencies: { enabled: false }, newCodeReference: null },
      resolvePluginsFrom: [CLI_DIR],
    });

    await expect(writeReport(report, path.join(root, ".qualis"), ["json"], 5, { confineTo: root })).rejects.toThrow(
      /leads outside the analysed project/,
    );

    expect(readdirSync(outside)).toEqual([]);
  }, 60_000);
});
