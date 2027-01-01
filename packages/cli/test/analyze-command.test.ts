import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLUGIN_API_VERSION } from "@qualis/plugin-api";
import { gitPath } from "../../core/test/git-path.js";
import {
  EXIT,
  readConfig,
  readIndex,
  readReport,
  removeTempDirs,
  run,
  runOnTerminal,
  tempDir,
  write,
} from "./cli-test-kit.js";

const BASE = { newCode: { reference: null }, dependencies: { enabled: false }, plugins: ["@qualis/plugin-typescript"] };

/** A folder with one JavaScript file, and an eval in it unless `clean`. */
function project(config: object = {}, clean = false): string {
  const dir = tempDir();

  write(dir, "index.js", clean ? "export const a = 1;\n" : "export const run = (code) => eval(code);\n");
  write(dir, "qualis.config.json", { ...BASE, ...config });

  return dir;
}

/** A folder with two npm projects and no choice between one report and one per project. */
function several(): string {
  const dir = tempDir();

  write(dir, "package.json", { name: "shop", workspaces: ["packages/*"] });
  write(dir, "qualis.config.json", BASE);

  for (const name of ["api", "web"]) {
    write(dir, `packages/${name}/package.json`, { name: `@shop/${name}` });
    write(dir, `packages/${name}/index.js`, "export const a = 1;\n");
  }

  return dir;
}

beforeEach(() => {
  vi.stubEnv("GITHUB_ACTIONS", "");
  vi.stubEnv("CI", "");
});

afterEach(() => vi.unstubAllEnvs());
afterAll(removeTempDirs);

describe("the options of qualis analyze", () => {
  it("replace the reports of the configuration, embed the sources and print the issues", async () => {
    const dir = project({ coverage: { reports: ["none.info"] } });

    write(dir, "my.info", "SF:index.js\nDA:1,1\nend_of_record\n");
    write(dir, "my.xml", '<testsuites><testsuite name="s"><testcase name="t" classname="c"/></testsuite></testsuites>');

    write(dir, "lint.json", [
      {
        filePath: path.join(dir, "index.js"),
        messages: [{ ruleId: "x", severity: 2, message: "odd", line: 1, column: 1 }],
      },
    ]);

    const args = ["--coverage", "my.info", "--tests", "my.xml", "--external", "lint.json", "--include-sources"];
    const { code, out } = await run(["analyze", ...args, "--issues", "--no-fail", "-f", "json,sarif"], dir);
    const report = readReport(path.join(dir, ".qualis/report.json"));

    expect(code).toBe(EXIT.ok);
    expect(report.coverageReports).toEqual(["my.info"]);
    expect(report.measures.overall.tests?.passed).toBe(1);
    expect(report.externalIssueReports).toEqual(["lint.json"]);
    expect(JSON.stringify(report.files)).toContain("eval(code)");
    expect(existsSync(path.join(dir, ".qualis/report.sarif"))).toBe(true);
    expect(out).toMatch(/^index\.js:1:\d+ {2}\S+ +/m);
    expect(out).toContain(`Report: ${path.join(".qualis", "report.json")}\n`);
    expect(out).toContain(`Report: ${path.join(".qualis", "report.sarif")}\n`);
  }, 60_000);

  it("choose the reference of the new code, and the check of the dependencies", async () => {
    const dir = project({ dependencies: { enabled: true } }, true);

    execFileSync(gitPath(), ["init", "-q", dir]);

    const refused = await run(["analyze", dir, "--new-code", "no-such-reference", "--no-dependencies"]);

    expect(refused.code).toBe(EXIT.error);
    expect(refused.err).toContain("no-such-reference");

    const off = await run(["analyze", dir, "--new-code", "no-such-reference", "--no-new-code", "--no-dependencies"]);
    const file = path.join(dir, ".qualis/report.json");

    expect(off.code).toBe(EXIT.ok);
    expect(readReport(file).dependencies).toBeUndefined();

    await run(["analyze", dir, "--no-new-code", "--offline"]);
    expect(readReport(file).analysis.parameters?.dependencies?.offline).toBe(true);
  }, 60_000);

  it("--strict fails the conditions without data, and excludes --no-strict", async () => {
    const dir = project(
      { qualityGate: { conditions: [{ metric: "testFailures", operator: "gt", threshold: 0 }] } },
      true,
    );

    expect((await run(["analyze", dir, "-q", "--strict"])).code).toBe(EXIT.gateFailed);
    const lenient = await run(["analyze", dir, "-q"]);

    expect(lenient.code).toBe(EXIT.ok);
    expect(lenient.err).toContain("quality gate: testFailures (overall) not evaluated: no test report");

    expect(await run(["analyze", dir, "--strict", "--no-strict"])).toEqual({
      code: EXIT.error,
      out: "",
      err: "error: --strict and --no-strict cannot be used together\n",
    });
  }, 60_000);

  it("--verbose prints the messages of the plugins", async () => {
    const dir = project({}, true);
    const plugin = {
      id: "talk",
      name: "Talk",
      version: "1.0.0",
      apiVersion: PLUGIN_API_VERSION,
      languages: [{ id: "talk", name: "Talk", extensions: [".talk"] }],
      rules: [],
    };

    write(
      dir,
      "plugin.mjs",
      `const prepare = ({ log }) => {
        log.log("info", "hello");
        log.log("error", "trouble");
      };
      const analyzeFile = () => ({ issues: [] });

      export default { ...${JSON.stringify(plugin)}, prepare, analyzeFile };\n`,
    );

    write(dir, "a.talk", "x\n");
    write(dir, "qualis.config.json", { ...BASE, plugins: [{ module: "./plugin.mjs" }] });

    const silent = await run(["analyze", dir, "--trust"]);

    expect(silent.err).toContain("error: ");
    expect(silent.err).toContain("trouble");
    expect(silent.err).not.toContain("hello");
    expect((await run(["analyze", dir, "--trust", "--verbose"])).err).toMatch(/^info: .*hello$/m);
  }, 60_000);

  it("reports an error as an annotation on GitHub Actions", async () => {
    vi.stubEnv("GITHUB_ACTIONS", "true");

    const { err } = await run(["analyze", "--config", "100%.json"], tempDir());

    expect(err).toBe(
      "error: Configuration file not found: 100%.json\n::error title=Qualis::Configuration file not found: 100%25.json\n",
    );
  });
});

describe("qualis analyze on a terminal", () => {
  it("shows the progress and clears it before the summary", async () => {
    const { code, err } = await runOnTerminal(["analyze"], [], project({}, true));

    expect(code).toBe(EXIT.ok);
    expect(err).toContain("\rAnalysing 1/1\u001b[K");
    expect(err).toContain("\rComputing measures…\u001b[K");
    expect(err.endsWith("\r\u001b[K")).toBe(true);
  }, 60_000);

  it("asks before running the project's own commands, and remembers the answer", async () => {
    const dir = project({ tests: { run: "echo ran-the-tests" } }, true);
    const asked = await runOnTerminal(["analyze", dir], ["y"]);

    expect(asked.out).toContain('  tests.run   "echo ran-the-tests"\n');
    expect(asked.out).toContain("Run it? [y/N] ");
    expect(asked.err).toContain("\r\u001b[K$ echo ran-the-tests (tests.run 1/1)\n");

    const again = await runOnTerminal(["analyze", dir, "--force"], []);

    expect(again.out).not.toContain("Run it?");
    expect(again.err).toContain("Trusted: remembered answer (qualis trust revoke forgets it).\n");
    expect(again.err).toContain("ran-the-tests");
  }, 60_000);

  it("does not trust the project when the input ends before the answer, and remembers nothing", async () => {
    const dir = project({ tests: { run: "echo ran-the-tests" } }, true);
    const { code, out, err } = await runOnTerminal(["analyze", dir], []);

    expect(code).toBe(EXIT.ok);
    expect(out).toContain("Run it? [y/N] \n");
    expect(err).toContain("Not trusted: the input ended before an answer.\n");
    expect(err).toContain("security: tests.run not run");
    expect(err).not.toContain("$ echo");

    // Nothing was remembered: the next run asks again.
    expect((await runOnTerminal(["analyze", dir], ["n"])).out).toContain("Run it? [y/N] ");
  }, 60_000);

  it("gives each question its own line when the answers come all together", async () => {
    const dir = several();

    write(dir, "packages/api/qualis.config.json", { tests: { run: "echo api-tests" } });
    const answered = await runOnTerminal(["analyze", dir], ["2", "Mine", "n", "y"]);

    expect(answered.code).toBe(EXIT.ok);
    expect(answered.out).toContain("Run it? [y/N] ");
    expect(answered.err).toContain("$ echo api-tests (tests.run 1/1)\n");
  }, 60_000);

  it("does not trust the project when the answers end after the choice of the layout", async () => {
    const dir = several();

    write(dir, "packages/api/qualis.config.json", { tests: { run: "echo api-tests" } });
    const { code, out, err } = await runOnTerminal(["analyze", dir], ["2", "Mine", "n"]);

    expect(code).toBe(EXIT.ok);
    expect(out).toContain("Run it? [y/N] ");
    expect(err).toContain("Not trusted: the input ended before an answer.\n");
    expect(err).not.toContain("$ echo");
  }, 60_000);

  it("analyses nothing when the input ends before the choice of the layout", async () => {
    const dir = several();
    const { code, err } = await runOnTerminal(["analyze", dir], ["2"]);

    expect(code).toBe(EXIT.error);
    expect(err).toContain("error: no answer: the input ended\n");
    expect(existsSync(path.join(dir, ".qualis"))).toBe(false);
  });

  it("ignores the results folder in git when saving the answer creates the configuration", async () => {
    const dir = several();

    rmSync(path.join(dir, "qualis.config.json"));
    execFileSync(gitPath(), ["init", "-q", dir]);
    const { out } = await runOnTerminal(["analyze", "--no-dependencies"], ["1", ""], dir);

    expect(out).toContain("Added .qualis/ to .gitignore\n");
    expect(readFileSync(path.join(dir, ".gitignore"), "utf8")).toBe(".qualis/\n");
  }, 60_000);

  it("asks how to analyse several projects and saves the answer", async () => {
    const dir = several();
    const { code, out, err } = await runOnTerminal(["analyze"], ["3", "x", "2", "Mine", ""], dir);

    expect(code).toBe(EXIT.ok);
    expect(out).toContain("   1) packages/api   package.json       @shop/api\n");
    expect(out).toContain("Type the numbers of the projects, separated by commas.\n");
    expect(out).toContain("Saved in qualis.config.json\n");
    expect(out).toContain("all 1 quality gates passed");
    expect(out).toContain(`Solution: ${path.join(".qualis", "solution.json")}\n`);
    expect(err).toContain('Solution "Mine": 1 projects (from qualis.config.json)\n[1/1] packages/web @shop/web\n');

    expect(readConfig(path.join(dir, "qualis.config.json")).solution).toEqual({
      name: "Mine",
      projects: ["packages/web"],
    });
  }, 60_000);

  it("analyses once as answered without saving", async () => {
    const dir = several();
    const before = readFileSync(path.join(dir, "qualis.config.json"), "utf8");
    const { code } = await runOnTerminal(["analyze", dir], ["1", "n"]);

    expect(code).toBe(EXIT.ok);
    expect(existsSync(path.join(dir, ".qualis/report.json"))).toBe(true);
    expect(readFileSync(path.join(dir, "qualis.config.json"), "utf8")).toBe(before);
  }, 60_000);

  it("asks once for the code every project of a solution would run", async () => {
    const dir = several();

    write(dir, "packages/api/qualis.config.json", { tests: { run: "echo api-tests" } });
    write(dir, "packages/web/eslint.config.js", "export default [];\n");
    const { out, err } = await runOnTerminal(["analyze", dir, "--as", "solution"], ["n"]);

    expect(out).toContain('  packages/api: tests.run   "echo api-tests"\n');

    expect(out).toContain(
      "  packages/web: linter      eslint.config.js (its rule settings decide Qualis's equivalent rules)\n",
    );

    expect(err).toContain("(from the command line)\n");
    expect(err).toContain("security: packages/api: tests.run not run");
  }, 60_000);
});

describe("a solution with a project that cannot be analysed", () => {
  it("reports the error, analyses the others and exits with 2", async () => {
    const dir = several();

    write(dir, "packages/api/qualis.config.json", { rules: 3 });
    const { code, out, err } = await run(["analyze", "--as", "solution", "--issues"], dir);

    expect(code).toBe(EXIT.error);
    expect(err).toContain("error: packages/api: Invalid configuration");
    expect(out).toContain("all 1 quality gates passed · 1 not analysed");
    expect(out).toMatch(/^ {2}@shop\/api {2}error Invalid configuration/m);
    expect(out).toMatch(/^ {2}@shop\/web {2}✓ {5}A {3}A {3}A {9}– {7}0 {2}packages\/web\/\.qualis\/report\.json$/m);

    const index = readIndex(path.join(dir, ".qualis/solution.json"));

    expect(index.members[0]).toEqual({ path: "packages/api", key: "api", name: "@shop/api" });
  }, 60_000);

  it("keeps the options of the command line for every project", async () => {
    const dir = several();
    const options = ["--history", "0", "--output", "out", "-f", "sarif"];
    const { code, out } = await run(["analyze", dir, "-q", "--as", "solution", ...options]);

    expect({ code, out }).toEqual({ code: EXIT.ok, out: "" });
    expect(existsSync(path.join(dir, "packages/web/out/report.sarif"))).toBe(true);
    expect(existsSync(path.join(dir, "packages/web/out/history"))).toBe(false);
    expect(readIndex(path.join(dir, "out/solution.json")).members[1]).not.toHaveProperty("report");
  }, 60_000);
});
