import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Analyzer, SchemaValidator } from "../src/index.js";
import { here, CLI_DIR, write } from "./analyze-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const validate = SchemaValidator.validate.bind(SchemaValidator);

describe("process plugins that write JSON that is not a message", () => {
  it("ignore those lines with a warning and keep the plugin running", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-noisy-"));

    try {
      write(root, "app.ini", "name =\n");
      const plugin = { command: process.execPath, args: [path.join(here, "fixtures/noisy-stdio-plugin.mjs")] };

      write(root, "qualis.config.json", JSON.stringify({ plugins: [plugin], newCode: { reference: null } }));
      const report = await analyze({ baseDir: root, trustProject: true });

      expect(report.issues.map((i) => i.ruleId)).toEqual(["ini:empty-value"]);

      expect(report.diagnostics.filter((d) => d.message.includes("wrote JSON that is not a message"))).toHaveLength(3);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("test code", () => {
  let root: string;
  const run = (config: object) => {
    writeFileSync(
      path.join(root, "qualis.config.json"),
      JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, ...config }),
    );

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
    const report = await run({
      coverage: { reports: ["coverage/lcov.info"] },
      tests: { sources: ["**/*.test.*", "**/testing/**"] },
    });

    expect(validate("report", report).errors).toEqual([]);

    expect(report.files.filter((f) => f.test).map((f) => f.path)).toEqual([
      "src/app.test.ts",
      "src/testing/support.ts",
    ]);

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
    const scoped = await run({
      rules: { "typescript:no-eval": { scope: "all" } },
      tests: { sources: ["**/*.test.*", "**/testing/**"] },
    });

    expect(scoped.issues.filter((i) => i.ruleId === "typescript:no-eval").map((i) => i.path)).toEqual([
      "src/app.test.ts",
      "src/app.ts",
      "src/testing/support.ts",
    ]);

    const onlyTests = await run({
      rules: { "typescript:no-eval": { scope: "test" } },
      tests: { sources: ["**/*.test.ts"] },
    });

    expect(onlyTests.files.filter((f) => f.test).map((f) => f.path)).toEqual(["src/app.test.ts"]);

    expect(onlyTests.issues.filter((i) => i.ruleId === "typescript:no-eval").map((i) => i.path)).toEqual([
      "src/app.test.ts",
    ]);

    const none = await run({ tests: { sources: [] } });

    expect(none.files.some((f) => f.test)).toBe(false);
    expect(none.measures.overall.testCode).toEqual({ files: 0, lines: 0, ncloc: 0 });
  }, 60_000);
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

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: [{ module: "./plugin.mjs" }],
          newCode: { reference: null },
          dependencies: { enabled: false },
        }),
      );

      const report = await analyze({ baseDir: root, trustProject: true });

      expect(report.files.map((f) => f.path)).toEqual(["good.fl"]);
      expect(report.measures.overall.failedFiles).toBe(1);

      expect(report.diagnostics).toContainEqual(
        expect.objectContaining({ level: "error", source: "flaky", path: "bad.fl" }),
      );

      expect(report.qualityGate.conditions.find((c) => c.metric === "failedFiles")).toMatchObject({
        status: "failed",
        actual: 1,
      });

      expect(report.qualityGate.status).toBe("failed");
      expect(validate("report", report).errors).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
