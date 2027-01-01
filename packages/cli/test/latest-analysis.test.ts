import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportFingerprint } from "@qualis/core";
import { gitPath } from "../../core/test/git-path.js";
import { LatestAnalyses } from "../src/latest/latest-analyses.js";
import { EXIT, readReport, removeTempDirs, run, tempDir, write } from "./cli-test-kit.js";

const BASE = { newCode: { reference: null }, dependencies: { enabled: false }, plugins: ["@qualis/plugin-typescript"] };
const GATE = { qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] } };
const REUSED = /Nothing has changed since the analysis of .+--force/;

function git(dir: string, ...args: string[]): void {
  execFileSync(gitPath(), ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir });
}

/** A project that fails its gate, for an eval. */
function project(config: object = {}): string {
  const dir = tempDir();

  write(dir, "index.js", "export const run = (code) => eval(code);\n");
  write(dir, "qualis.config.json", { ...BASE, ...GATE, ...config });

  return dir;
}

function repository(config: object = {}): string {
  const dir = project(config);

  write(dir, ".gitignore", ".qualis/\ncoverage/\nplugins/\n");
  git(dir, "init", "-q");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "first");

  return dir;
}

const idOf = (dir: string) => readReport(path.join(dir, ".qualis/report.json")).analysis.id;

/** Runs the analysis twice with something in between; whether the second one was a new analysis. */
async function isAnalysedAgain(
  dir: string,
  between: () => void,
  args: string[] = [],
  then: string[] = args,
): Promise<boolean> {
  await run(["analyze", ...args], dir);
  const first = idOf(dir);

  between();
  const { err } = await run(["analyze", ...then], dir);
  const isNew = idOf(dir) !== first;

  expect(REUSED.test(err)).toBe(!isNew);

  return isNew;
}

const nothing = () => undefined;

beforeEach(() => {
  vi.stubEnv("GITHUB_ACTIONS", "");
  vi.stubEnv("CI", "");
});

afterEach(() => vi.unstubAllEnvs());
afterAll(removeTempDirs);

describe("an analysis of what was already analysed", () => {
  it.each([
    ["in a git repository", repository],
    ["outside git", project],
  ])("shows the latest result, with its exit code, %s", async (_, create) => {
    const dir = create();
    const first = await run(["analyze"], dir);
    const again = await run(["analyze"], dir);

    expect(first.code).toBe(EXIT.gateFailed);
    expect(first.err).not.toMatch(REUSED);
    expect(again.code).toBe(EXIT.gateFailed);
    expect(again.err).toMatch(REUSED);
    expect(again.out).toContain("FAILED");
    expect(readdirSync(path.join(dir, ".qualis/history"))).toHaveLength(1);
  });

  it("keeps the results of each output folder", async () => {
    const dir = project();

    await run(["analyze", "--output", "results"], dir);

    expect((await run(["analyze", "--output", "results"], dir)).err).toMatch(REUSED);
    expect((await run(["analyze"], dir)).err).not.toMatch(REUSED);
  });

  it("says nothing more with --quiet", async () => {
    const dir = project();

    await run(["analyze"], dir);
    const id = idOf(dir);

    expect(await run(["analyze", "--quiet"], dir)).toEqual({ code: EXIT.gateFailed, out: "", err: "" });
    expect(idOf(dir)).toBe(id);
  });

  it("analyses again with --force, and remembers that analysis", async () => {
    const dir = project();

    expect(await isAnalysedAgain(dir, nothing, [], ["--force"])).toBe(true);
    expect(await isAnalysedAgain(dir, nothing)).toBe(false);
  });

  it("always analyses in CI", async () => {
    vi.stubEnv("CI", "true");

    expect(await isAnalysedAgain(project(), nothing)).toBe(true);
  });
});

describe("a new analysis is made", () => {
  it.each<[string, (dir: string) => void]>([
    ["the code changes", (dir) => write(dir, "index.js", "export const a = 1;\n")],
    ["a file is added", (dir) => write(dir, "new.js", "export const a = 1;\n")],
    ["a file is deleted", (dir) => rmSync(path.join(dir, "index.js"))],
    ["the gate changes", (dir) => write(dir, "qualis.config.json", BASE)],
    ["there is a new commit", (dir) => git(dir, "commit", "-q", "--allow-empty", "-m", "second")],
    ["the report is deleted", (dir) => rmSync(path.join(dir, ".qualis/report.json"))],
    ["the report is not JSON", (dir) => write(dir, ".qualis/report.json", "{")],
  ])("when %s", async (_, change) => {
    const dir = repository();

    expect(await isAnalysedAgain(dir, () => change(dir))).toBe(true);
    expect(await isAnalysedAgain(dir, nothing)).toBe(false);
  });

  it("when a report that git ignores changes", async () => {
    const dir = repository({ coverage: { reports: ["coverage/lcov.info"] } });
    const coverage = (hits: number) => write(dir, "coverage/lcov.info", `SF:index.js\nDA:1,${hits}\nend_of_record\n`);

    coverage(1);

    expect(await isAnalysedAgain(dir, nothing)).toBe(false);
    expect(await isAnalysedAgain(dir, () => coverage(0))).toBe(true);
  });

  it("when a file git ignores changes and the configuration analyses it", async () => {
    const dir = repository({ respectGitignore: false });

    expect(await isAnalysedAgain(dir, () => write(dir, "plugins/x.js", "export const a = 1;\n"))).toBe(true);
  });

  it("when the options ask for something else", async () => {
    const dir = project();

    expect(await isAnalysedAgain(dir, nothing, [], ["--include-sources"])).toBe(true);
    expect(await isAnalysedAgain(dir, nothing, ["--format", "json"], ["--format", "json,sarif"])).toBe(true);
    expect(await isAnalysedAgain(dir, nothing, ["--format", "json,sarif"])).toBe(false);
  });

  it("when the report in the folder is not the one Qualis wrote", async () => {
    const dir = repository();
    const file = path.join(dir, ".qualis/report.json");

    const forge = () => {
      const report = readReport(file);

      report.qualityGate.status = "passed";
      writeFileSync(file, JSON.stringify(ReportFingerprint.add(report)));
    };

    expect(await isAnalysedAgain(dir, forge)).toBe(true);
    expect(readReport(file).qualityGate.status).toBe("failed");
  });
});

describe("the commands that run the tests", () => {
  const command = `node -e "require('node:fs').appendFileSync('coverage/runs','x')"`;
  const runs = (dir: string) => readFileSync(path.join(dir, "coverage/runs"), "utf8").length;

  it("do not run again when nothing has changed", async () => {
    const dir = repository({ tests: { run: [command], reports: ["coverage/runs*"] } });

    write(dir, "coverage/runs", "");

    expect(await isAnalysedAgain(dir, nothing, ["--trust"])).toBe(false);
    expect(runs(dir)).toBe(1);
  });

  it("run again when they failed", async () => {
    const dir = repository({ tests: { run: [`${command} && exit 1`] } });

    write(dir, "coverage/runs", "");

    expect(await isAnalysedAgain(dir, nothing, ["--trust"])).toBe(true);
    expect(runs(dir)).toBe(2);
  });
});

describe("a plugin the project provides", () => {
  const plugin = (name: string) => `export default {
    id: "own", name: "${name}", version: "1.0.0", apiVersion: 1,
    languages: [{ id: "own", name: "Own", extensions: [".own"] }], rules: [],
    analyzeFile: () => ({ issues: [], measures: {}, codeLines: [] }),
  };\n`;

  it("is compared by its content, also when git ignores it", async () => {
    const dir = repository({ plugins: ["@qualis/plugin-typescript", { module: "./plugins/own.mjs" }] });

    write(dir, "plugins/own.mjs", plugin("One"));

    expect(await isAnalysedAgain(dir, nothing, ["--trust"])).toBe(false);
    expect(await isAnalysedAgain(dir, () => write(dir, "plugins/own.mjs", plugin("Two")), ["--trust"])).toBe(true);
  });

  it("asks for a new analysis every time when it cannot be read whole", async () => {
    const outside = tempDir();

    write(outside, "own.mjs", plugin("Outside"));
    const module = path.join(outside, "own.mjs");
    const dir = repository({ plugins: ["@qualis/plugin-typescript", { module }] });

    expect(await isAnalysedAgain(dir, nothing, ["--trust"])).toBe(true);
  });
});

describe("the projects of a solution", () => {
  it("keep their results until a file of the solution changes", async () => {
    const dir = tempDir();

    write(dir, "package.json", { name: "shop", workspaces: ["packages/*"] });
    write(dir, "qualis.config.json", { ...BASE, layout: "solution" });

    for (const name of ["api", "web"]) {
      write(dir, `packages/${name}/package.json`, { name: `@shop/${name}` });
      write(dir, `packages/${name}/index.js`, "export const a = 1;\n");
    }

    const ids = () => ["api", "web"].map((name) => idOf(path.join(dir, "packages", name)));

    await run(["analyze"], dir);
    const first = ids();
    const again = await run(["analyze"], dir);

    expect(again.code).toBe(EXIT.ok);
    expect(again.err.match(/Nothing has changed/g)).toHaveLength(2);
    expect(again.out).toContain("2 projects");
    expect(ids()).toEqual(first);

    write(dir, "packages/api/index.js", "export const a = 2;\n");
    await run(["analyze"], dir);

    expect(ids().filter((id) => first.includes(id))).toEqual([]);
  });
});

describe("the latest analyses", () => {
  const analysis = { sources: "a", produced: "b", report: "c" };

  it("are found by project and output folder", () => {
    const analyses = new LatestAnalyses(path.join(tempDir(), "analyses"));

    analyses.save("/p", "/p/.qualis", analysis);

    expect(analyses.find("/p", "/p/.qualis")).toEqual(analysis);
    expect(analyses.find("/p", "/elsewhere")).toBeNull();
  });

  it.each(["null", "1", '{"sources":"a"}', "{"])("are not read from %s", (content) => {
    const folder = tempDir();
    const analyses = new LatestAnalyses(folder);

    analyses.save("/p", "/o", analysis);
    writeFileSync(path.join(folder, readdirSync(folder)[0] ?? ""), content);

    expect(analyses.find("/p", "/o")).toBeNull();
  });

  it("do not stop an analysis when they cannot be written", () => {
    const folder = path.join(write(tempDir(), "file", ""), "analyses");

    new LatestAnalyses(folder).save("/p", "/o", analysis);

    expect(existsSync(folder)).toBe(false);
  });
});
