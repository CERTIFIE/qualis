import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Analyzer, TestRunnerDetector, SchemaValidator } from "../src/index.js";

const analyze = Analyzer.analyze.bind(Analyzer);

const detectTestRunner = TestRunnerDetector.detect.bind(TestRunnerDetector);

const validate = SchemaValidator.validate.bind(SchemaValidator);

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI_DIR = path.resolve(here, "../../cli");
const dirs: string[] = [];

function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "qualis-missing-"));

  dirs.push(root);

  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }

  return root;
}

afterEach(() => {
  for (const d of dirs.splice(0)) {
    rmSync(d, { recursive: true, force: true });
  }
});

const config = (extra: object = {}) =>
  JSON.stringify({
    plugins: ["@qualis/plugin-typescript"],
    newCode: { reference: null },
    dependencies: { enabled: false },
    ...extra,
  });
const VITEST = {
  "package.json": JSON.stringify({ name: "x", devDependencies: { vitest: "^3.2.0" } }),
  "src/a.ts": "export const a = (x: number) => x + 1;\n",
  "test/a.test.ts": "import { a } from '../src/a';\na(1);\n",
};

describe("test runner detection", () => {
  it("recognises Vitest, Jest and .NET test projects", async () => {
    expect(
      (await detectTestRunner(project({ "package.json": JSON.stringify({ devDependencies: { vitest: "1" } }) })))
        ?.command,
    ).toContain("--reporter=junit");

    const jest = await detectTestRunner(project({ "package.json": JSON.stringify({ scripts: { test: "jest" } }) }));

    expect(jest?.runner).toBe("Jest");
    expect(jest?.note).toContain("jest-junit");
    const dotnet = await detectTestRunner(
      project({
        "tests/App.Tests/App.Tests.csproj":
          '<Project><ItemGroup><PackageReference Include="xunit" Version="2.9.0" /></ItemGroup></Project>',
      }),
    );

    expect(dotnet).toMatchObject({ runner: "dotnet test", reports: ["TestResults/*.trx"] });
    expect(await detectTestRunner(project({ "src/a.ts": "" }))).toBeNull();
  });

  it.each([
    ["node --test", true],
    ["tsc && node --experimental-strip-types --test src", true],
    ["/usr/local/bin/node --test-only", true],
    ["node build.js; echo --test", false],
    ["nodemon --test", false],
    ["vitest --test", false],
  ])("recognises node's test runner in %s: %s", async (test, expected) => {
    const hint = await detectTestRunner(project({ "package.json": JSON.stringify({ scripts: { test } }) }));

    expect(hint?.runner === "node:test").toBe(expected);
  });
});

describe("missing test and coverage data", () => {
  it("says the tests were not run with a report, and which command writes one", async () => {
    const root = project({
      ...VITEST,
      "qualis.config.json": config({
        tests: { reports: ["**/junit.xml"] },
        coverage: { reports: ["coverage/lcov.info"] },
      }),
    });
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(report.measures.overall.tests).toBeNull();
    const tests = report.analysis.missingData?.tests;

    expect(tests).toMatchObject({
      reason: "no-match",
      testFiles: 1,
      patterns: ["**/junit.xml"],
      runner: { name: "Vitest", reports: ["junit.xml"] },
    });

    expect(tests?.message).toContain("1 test file");
    expect(tests?.fix).toContain(tests!.runner!.command);
    // **/junit.xml already matches junit.xml: nothing to add to the configuration.
    expect(tests?.fix).not.toContain("add junit.xml");
    const coverage = report.analysis.missingData?.coverage;

    expect(coverage).toMatchObject({ reason: "no-match", runner: { reports: ["coverage/lcov.info"] } });
    expect(coverage?.runner?.command).toContain("--coverage");
    expect(validate("report", report).valid).toBe(true);
  });

  it("tells that tests.run was skipped for an untrusted project", async () => {
    const root = project({
      ...VITEST,
      "qualis.config.json": config({ tests: { run: "npx vitest run", reports: ["junit.xml"] } }),
    });
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(report.analysis.missingData?.tests).toMatchObject({ reason: "not-trusted" });
    expect(report.analysis.missingData?.tests?.fix).toContain("--trust");
  });

  it("asks to configure tests.reports when none is set", async () => {
    const root = project({ ...VITEST, "qualis.config.json": config() });
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
    const tests = report.analysis.missingData?.tests;

    expect(tests?.reason).toBe("not-configured");
    expect(tests?.fix).toContain("add junit.xml to tests.reports");
  });

  it("says when the project has no tests at all", async () => {
    const root = project({ "src/a.ts": "export const a = 1;\n", "qualis.config.json": config() });
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(report.analysis.missingData?.tests?.reason).toBe("no-test-code");
    expect(report.analysis.missingData?.coverage?.reason).toBe("no-test-code");
  });

  it("is left out when the reports are there", async () => {
    const root = project({
      ...VITEST,
      "junit.xml": '<testsuites><testsuite name="s" tests="1"><testcase name="t" time="0.1"/></testsuite></testsuites>',
      "qualis.config.json": config({ tests: { reports: ["junit.xml"] } }),
    });
    const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

    expect(report.measures.overall.tests?.total).toBe(1);
    expect(report.analysis.missingData?.tests).toBeUndefined();
    expect(report.analysis.missingData?.coverage?.reason).toBe("not-configured");
  });
});
