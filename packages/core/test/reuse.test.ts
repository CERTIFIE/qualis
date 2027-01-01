import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runTool } from "@qualis/plugin-api";
import type { Diagnostic, Report } from "@qualis/schema";
import { Analyzer, AnalysisInputs, ConfigResolver, ProjectFiles, ReusableReport } from "../src/index.js";
import { UNTRUSTED_REASON } from "../../../plugins/roslyn/src/index.js";
import { FileDigest } from "../src/reuse/file-digest.js";

const roots: string[] = [];

function folder(files: Record<string, string> = {}): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "qualis-reuse-")));

  roots.push(dir);

  for (const [name, content] of Object.entries(files)) {
    write(dir, name, content);
  }

  return dir;
}

function write(dir: string, name: string, content: string): void {
  mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  writeFileSync(path.join(dir, name), content);
}

afterAll(() => {
  for (const dir of roots) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("the digest of files", () => {
  it("does not depend on their order, and changes with a name, a content or a missing file", async () => {
    const dir = folder({ a: "1", b: "2", c: "1" });
    const digest = await FileDigest.ofFiles(dir, ["a", "b"]);

    expect(await FileDigest.ofFiles(dir, ["b", "a", "a"])).toBe(digest);
    expect(await FileDigest.ofFiles(dir, ["c", "b"])).not.toBe(digest);

    write(dir, "a", "3");
    const changed = await FileDigest.ofFiles(dir, ["a", "b"]);

    rmSync(path.join(dir, "a"));

    expect(new Set([digest, changed, await FileDigest.ofFiles(dir, ["a", "b"])]).size).toBe(3);
  });

  it("follows a link to a file, and does not enter a folder", async () => {
    const dir = folder({ a: "1", "sub/b": "2" });

    symlinkSync("a", path.join(dir, "link"));
    const link = await FileDigest.ofFiles(dir, ["link"]);
    const sub = await FileDigest.ofFiles(dir, ["sub"]);

    write(dir, "a", "3");
    write(dir, "sub/b", "3");

    expect(await FileDigest.ofFiles(dir, ["link"])).not.toBe(link);
    expect(await FileDigest.ofFiles(dir, ["sub"])).toBe(sub);
  });

  it("knows a very large file by its size and the time of its last change", async () => {
    const dir = folder({ big: "" });
    const big = path.join(dir, "big");

    truncateSync(big, 17 * 1024 * 1024);
    const digest = await FileDigest.ofFiles(dir, ["big"]);

    utimesSync(big, 1, 1);

    expect(await FileDigest.ofFiles(dir, ["big"])).not.toBe(digest);
  });
});

describe("the inputs of an analysis", () => {
  const read = async (dir: string, overrides = {}) =>
    AnalysisInputs.read(await ProjectFiles.in(dir), { baseDir: dir, overrides }, path.join(dir, ".qualis"), null);

  it("do not include the results of Qualis", async () => {
    const dir = folder({ "a.js": "", "qualis.config.json": '{"output":{"dir":"results"}}' });
    const output = path.join(dir, "results");
    const sources = async () =>
      (await AnalysisInputs.read(await ProjectFiles.in(dir), { baseDir: dir }, output, null)).sources;
    const before = await sources();

    write(dir, "results/report.json", "{}");
    write(dir, "results/history/1.json", "{}");

    expect(await sources()).toBe(before);
  });

  it("include the generated types, the installed packages and the build logs", async () => {
    const dir = folder({ "App/App.csproj": "<Project/>" });
    const seen = new Set([(await read(dir)).produced]);

    for (const name of [
      "dist/index.d.ts",
      "node_modules/.modules.yaml",
      "App/obj/project.assets.json",
      "App/b.sarif",
    ]) {
      write(dir, name, "x");
      seen.add((await read(dir)).produced);
    }

    expect(seen.size).toBe(5);
  });

  it("include the code outside git, not the outputs of its tools", async () => {
    const dir = folder({ "package.json": "{}", "src/a.js": "1" });
    const before = (await read(dir)).sources;

    write(dir, "coverage/index.html", "1");

    expect((await read(dir)).sources).toBe(before);

    write(dir, "src/build/b.js", "1");

    expect((await read(dir)).sources).not.toBe(before);
  });

  it("include what is installed above a project, and the build log of a trusted one outside it", async () => {
    const project = "<Project><PropertyGroup><ErrorLog>../../log.sarif</ErrorLog></PropertyGroup></Project>";
    const dir = folder({ "packages/app/App.csproj": project });
    const baseDir = path.join(dir, "packages/app");
    const files = await ProjectFiles.in(dir);
    const produced = async (trustProject: boolean) =>
      (await AnalysisInputs.read(files, { baseDir, trustProject }, path.join(baseDir, ".qualis"), null)).produced;
    const before = await produced(false);

    write(dir, "log.sarif", "{}");

    expect(await produced(false)).toBe(before);
    expect(await produced(true)).not.toBe(before);

    write(dir, "node_modules/.package-lock.json", "{}");

    expect(await produced(false)).not.toBe(before);
  });

  it("include the plugins of the configuration, with their options", async () => {
    const plugins = (options: object) =>
      JSON.stringify({ plugins: [{ module: "@qualis/plugin-typescript", options }, { command: "my-plugin" }] });
    const dir = folder({ "qualis.config.json": plugins({}) });
    const { sources } = await read(dir);

    expect((await read(dir)).sources).toBe(sources);

    write(dir, "qualis.config.json", plugins({ a: 1 }));

    expect((await read(dir)).sources).not.toBe(sources);
  });

  it("are not known when a report changes during an analysis that runs no command", async () => {
    const dir = folder({ "lcov.info": "1" });
    const reports = { coverageReports: ["lcov.info"] };
    const inputs = await read(dir, reports);
    const withCommands = await read(dir, { ...reports, testCommands: ["npm test"] });

    expect(await inputs.producedAfter()).toBe(inputs.produced);

    write(dir, "lcov.info", "2");

    expect(await inputs.producedAfter()).toBeNull();
    expect(await withCommands.producedAfter()).toBe((await read(dir, reports)).produced);
  });
});

describe("a report can be shown again", async () => {
  const dir = folder({ "a.js": "export const a = 1;\n" });
  const report = await Analyzer.analyze({
    baseDir: dir,
    overrides: { dependencies: { enabled: false } },
  });
  const config = ConfigResolver.load(dir);
  const finished = new Date(report.analysis.finishedAt).getTime();
  const after = (hours: number) => new Date(finished + hours * 3_600_000);
  const diagnosed = (diagnostic: Partial<Diagnostic>): Report => ({
    ...report,
    diagnostics: [{ level: "warning", source: "core", message: "m", ...diagnostic }],
  });
  const checked = (status: "ok" | "partial", staleSince?: string): Report => ({
    ...report,
    dependencies: {
      manifests: [],
      packages: 1,
      privatePackages: 0,
      excludedPackages: 0,
      vulnerabilities: [],
      sources: [
        { id: "osv", name: "OSV.dev", status, checked: 1, total: 1, fromCache: 0, ...(staleSince && { staleSince }) },
      ],
    },
  });

  it("unless a command, a plugin or a file failed", () => {
    expect(ReusableReport.is(diagnosed({}), config)).toBe(true);
    expect(ReusableReport.is(diagnosed({ source: "typescript", path: "a.js" }), config)).toBe(true);
    expect(ReusableReport.is(diagnosed({ source: "typescript" }), config)).toBe(false);
    expect(ReusableReport.is(diagnosed({ source: "tests.run" }), config)).toBe(false);
    expect(ReusableReport.is(diagnosed({ level: "error", path: "a.js" }), config)).toBe(false);
  });

  it("when a plugin is skipped for a reason that still holds", async () => {
    const reasonOf = async (name: string) =>
      await runTool(name, [], { cwd: dir, timeoutMinutes: 1, install: "install it" }).then(
        () => "",
        (error: unknown) => (error as Error).message,
      );
    const missing = await reasonOf("qualis-no-such-program");
    const skipped = (reason: string) =>
      ReusableReport.is(
        diagnosed({ source: "pack", message: `prepare failed, its rules are skipped: ${reason}` }),
        config,
      );

    expect(missing).toContain("not found");
    expect(skipped(missing)).toBe(true);
    // Installed since then.
    expect(skipped(missing.replace("qualis-no-such-program", "git"))).toBe(false);
    expect(skipped(UNTRUSTED_REASON)).toBe(true);
    expect(skipped("RuboCop failed: no output")).toBe(false);
  });

  it("while the known vulnerabilities are recent, when the dependencies were checked", () => {
    expect(ReusableReport.is(checked("ok"), config, after(1))).toBe(true);
    expect(ReusableReport.is(checked("ok"), config, after(config.dependencies.cacheHours))).toBe(false);
    expect(ReusableReport.is(report, config, after(1000))).toBe(true);
  });

  it("unless an advisory database did not answer, or an accepted vulnerability expired", () => {
    const until = after(1).toISOString();
    const ignoring = { ...config, dependencies: { ...config.dependencies, ignore: [{ id: "X", reason: "r", until }] } };
    const offline = { ...config, dependencies: { ...config.dependencies, offline: true } };

    expect(ReusableReport.is(checked("partial"), config, after(1))).toBe(false);
    expect(ReusableReport.is(checked("ok", until), config, after(1))).toBe(false);
    expect(ReusableReport.is(checked("partial"), offline, after(1))).toBe(true);
    expect(ReusableReport.is(checked("ok"), ignoring, after(0.5))).toBe(true);
    expect(ReusableReport.is(checked("ok"), ignoring, after(2))).toBe(false);
  });
});
