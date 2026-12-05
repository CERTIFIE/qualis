import { mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analyze, validate } from "../src/index.js";
import { CLI_DIR, write } from "./analyze.helpers.js";

describe("test code", () => {
  let root: string;
  const run = (config: object) => {
    writeFileSync(path.join(root, "qualis.config.json"), JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, ...config }));

    return analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
  };

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "qualis-tests-"));
    write(root, "src/app.ts", "export function run(code: string) {\n  return eval(code);\n}\n");
    write(root, "src/app.test.ts", "declare const x: number;\neval('1');\nexport const bad = x === NaN;\n");
    write(root, "src/testing/support.ts", "export function check(code: string) {\n  return eval(code);\n}\n");
    write(root, "coverage/lcov.info", "SF:src/app.ts\nDA:1,1\nDA:2,1\nend_of_record\n");
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("leaves test files out of the measures and applies only bug rules to them by default", async () => {
    const report = await run({ coverage: { reports: ["coverage/lcov.info"] }, tests: { sources: ["**/*.test.*", "**/testing/**"] } });

    expect(validate("report", report).errors).toEqual([]);
    expect(report.files.filter((f) => f.test).map((f) => f.path)).toEqual(["src/app.test.ts", "src/testing/support.ts"]);
    expect(report.measures.overall.files).toBe(1);
    expect(report.measures.overall.ncloc).toBe(report.files.find((f) => f.path === "src/app.ts")!.measures.ncloc);
    expect(report.measures.overall.testCode).toMatchObject({ files: 2 });
    expect(report.measures.overall.functionStats.count).toBe(1);
    // Test files are not counted as uncovered.
    expect(report.measures.overall.coverage).toMatchObject({ linesToCover: 2, coveredLines: 2 });
    const issues = report.issues.map((i) => `${i.path}:${i.ruleId}`);

    expect(issues).toContain("src/app.ts:typescript:no-eval");
    expect(issues).toContain("src/app.test.ts:typescript:no-compare-nan");
    expect(issues.filter((i) => i.includes("no-eval"))).toEqual(["src/app.ts:typescript:no-eval"]);
    expect(report.rules.find((r) => r.id === "typescript:no-eval")!.scope).toBe("main");
    expect(report.rules.find((r) => r.id === "typescript:no-compare-nan")!.scope).toBe("all");
  }, 60_000);

  it("follows the configured test sources and rule scopes", async () => {
    const scoped = await run({ rules: { "typescript:no-eval": { scope: "all" } }, tests: { sources: ["**/*.test.*", "**/testing/**"] } });

    expect(scoped.issues.filter((i) => i.ruleId === "typescript:no-eval").map((i) => i.path)).toEqual(["src/app.test.ts", "src/app.ts", "src/testing/support.ts"]);
    const onlyTests = await run({ rules: { "typescript:no-eval": { scope: "test" } }, tests: { sources: ["**/*.test.ts"] } });

    expect(onlyTests.files.filter((f) => f.test).map((f) => f.path)).toEqual(["src/app.test.ts"]);
    expect(onlyTests.issues.filter((i) => i.ruleId === "typescript:no-eval").map((i) => i.path)).toEqual(["src/app.test.ts"]);
    const none = await run({ tests: { sources: [] } });

    expect(none.files.some((f) => f.test)).toBe(false);
    expect(none.measures.overall.testCode).toEqual({ files: 0, lines: 0, ncloc: 0 });
  }, 60_000);
});

describe("tests.run commands", () => {
  let root: string;
  const node = JSON.stringify(process.execPath);
  /** Writes reports/junit.xml with one passing and `failures` failing tests, then exits with `exit`. */
  const makeReport = (failures: number, exit = 0) => `${node} make-report.mjs ${failures} ${exit}`;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "qualis-run-"));
    write(root, "src/a.ts", "export const twice = (x: number) => x * 2;\n");
    write(
      root,
      "make-report.mjs",
      [
        'import { mkdirSync, writeFileSync } from "node:fs";',
        "const [failures, exit] = process.argv.slice(2).map(Number);",
        'mkdirSync("reports", { recursive: true });',
        'const failed = Array.from({ length: failures }, (_, i) => `<testcase name="f${i}"><failure message="boom"/></testcase>`).join("");',
        'writeFileSync("reports/junit.xml", `<testsuite name="unit"><testcase name="ok"/>${failed}</testsuite>`);',
        'console.log(`wrote ${failures} failure(s) in ${process.cwd()}`);',
        "process.exit(exit);",
      ].join("\n"),
    );
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const run = async (tests: Record<string, unknown>, overrides: Record<string, unknown> = {}) => {
    write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, tests }));
    let output = "";
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], trustProject: true, overrides, onCommandOutput: (chunk) => (output += chunk) });

    expect(validate("report", report).errors).toEqual([]);

    return { report, output, messages: report.diagnostics.filter((d) => d.source === "tests.run").map((d) => `${d.level}: ${d.message}`) };
  };

  it("runs the commands in the project folder before reading the reports", async () => {
    const { report, output, messages } = await run({ run: makeReport(0), reports: ["reports/*.xml"] });

    expect(output).toContain(`wrote 0 failure(s) in ${realpathSync(root)}`);
    expect(report.measures.overall.tests).toMatchObject({ total: 1, passed: 1, failed: 0 });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/^info: ".*make-report\.mjs 0 0" succeeded in \d+\.\d s$/);
  }, 60_000);

  it("goes on after a failing command, runs the next ones and reports the failure as a warning", async () => {
    const { report, messages } = await run({ run: [makeReport(2, 3), `${node} -e "console.error('second ran')" && exit 0`], reports: ["reports/*.xml"] });

    expect(report.measures.overall.tests).toMatchObject({ total: 3, failed: 2 });
    expect(messages[0]).toMatch(/^warning: ".*" exited with code 3 after \d+\.\d s; the analysis goes on .*Last output:\nwrote 2 failure\(s\)/s);
    expect(messages[1]).toMatch(/^info: .*second ran.* succeeded/);
    expect(report.qualityGate.conditions.find((c) => c.metric === "testFailures")?.status).toBe("failed");
  }, 60_000);

  it("warns about reports the commands did not rewrite", async () => {
    utimesSync(path.join(root, "reports/junit.xml"), new Date(2020, 0, 1), new Date(2020, 0, 1));
    const { report } = await run({ run: "echo nothing to do", reports: ["reports/*.xml"] });

    expect(report.diagnostics.map((d) => d.message)).toContain("1 test report(s) were not rewritten by tests.run and may be stale: reports/junit.xml");
  }, 60_000);

  it("can be replaced or turned off by the caller", async () => {
    const off = await run({ run: makeReport(5), reports: ["reports/*.xml"] }, { testCommands: [] });

    expect(off.output).toBe("");
    expect(off.messages).toEqual([]);
    const replaced = await run({ run: makeReport(5), reports: ["reports/*.xml"] }, { testCommands: [makeReport(1)] });

    expect(replaced.report.measures.overall.tests).toMatchObject({ total: 2, failed: 1 });
  }, 60_000);

  it("reports a missing program as a failed command", async () => {
    const { messages } = await run({ run: "qualis-no-such-command-xyz" });

    // The shell starts but cannot find the program: it exits with 127 (sh) or 1 (cmd.exe).
    expect(messages[0]).toMatch(/^warning: "qualis-no-such-command-xyz" exited with code \d+/);
  }, 60_000);

  it("rejects invalid tests.run values", () => {
    expect(validate("config", { tests: { run: "" } }).valid).toBe(false);
    expect(validate("config", { tests: { run: [1] } }).valid).toBe(false);
    expect(validate("config", { tests: { run: ["npm test", "dotnet test"] } }).valid).toBe(true);
  });
});

describe("files a plugin cannot analyse", () => {
  it("are counted, named and fail the default gate: none disappears from the report silently", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-failed-"));

    try {
      write(
        root,
        "plugin.mjs",
        `export default {
  apiVersion: 1, id: "flaky", name: "Flaky", version: "1.0.0", languages: [{ id: "flaky", name: "Flaky", extensions: [".fl"] }], rules: [],
  analyzeFile({ file }) {
    if (file.path.includes("bad")) throw new Error("parser crashed");
    return { measures: { lines: 1, ncloc: 1, commentLines: 0, functions: 0, classes: 0, statements: 1, complexity: 0, cognitiveComplexity: 0 }, issues: [] };
  },
};
`,
      );
      write(root, "good.fl", "ok\n");
      write(root, "bad.fl", "boom\n");
      write(root, "qualis.config.json", JSON.stringify({ plugins: [{ module: "./plugin.mjs" }], newCode: { reference: null }, dependencies: { enabled: false } }));
      const report = await analyze({ baseDir: root, trustProject: true });

      expect(report.files.map((f) => f.path)).toEqual(["good.fl"]);
      expect(report.measures.overall.failedFiles).toBe(1);
      expect(report.diagnostics).toContainEqual(expect.objectContaining({ level: "error", source: "flaky", path: "bad.fl" }));
      expect(report.qualityGate.conditions.find((c) => c.metric === "failedFiles")).toMatchObject({ status: "failed", actual: 1 });
      expect(report.qualityGate.status).toBe("failed");
      expect(validate("report", report).errors).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
