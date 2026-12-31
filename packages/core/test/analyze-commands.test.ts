import { mkdtempSync, realpathSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Analyzer, SchemaValidator } from "../src/index.js";
import { CLI_DIR, write } from "./analyze-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const validate = SchemaValidator.validate.bind(SchemaValidator);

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
      "console.log(`wrote ${failures} failure(s) in ${process.cwd()}`);",
      "process.exit(exit);",
    ].join("\n"),
  );
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = async (tests: Record<string, unknown>, overrides: Record<string, unknown> = {}) => {
  write(
    root,
    "qualis.config.json",
    JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, tests }),
  );

  let output = "";
  const report = await analyze({
    baseDir: root,
    resolvePluginsFrom: [CLI_DIR],
    trustProject: true,
    overrides,
    onCommandOutput: (chunk) => (output += chunk),
  });

  expect(validate("report", report).errors).toEqual([]);

  return {
    report,
    output,
    messages: report.diagnostics.filter((d) => d.source === "tests.run").map((d) => `${d.level}: ${d.message}`),
  };
};

describe("tests.run commands", () => {
  it("stops a command at the time limit of tests.timeoutMinutes and goes on", async () => {
    const node = JSON.stringify(process.execPath);
    const { messages } = await run({ run: `${node} -e "setTimeout(() => {}, 30000)"`, timeoutMinutes: 0.005 });

    expect(messages).toEqual([
      `warning: "${node} -e "setTimeout(() => {}, 30000)"" was stopped after 0.005 minutes (tests.timeoutMinutes); the analysis goes on with the reports it wrote`,
    ]);
  }, 60_000);

  it("runs the commands in the project folder before reading the reports", async () => {
    const { report, output, messages } = await run({ run: makeReport(0), reports: ["reports/*.xml"] });

    expect(output).toContain(`wrote 0 failure(s) in ${realpathSync(root)}`);
    expect(report.measures.overall.tests).toMatchObject({ total: 1, passed: 1, failed: 0 });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/^info: ".*make-report\.mjs 0 0" succeeded in \d+\.\d s$/);
  }, 60_000);

  it("goes on after a failing command, runs the next ones and reports the failure as a warning", async () => {
    const { report, messages } = await run({
      run: [makeReport(2, 3), `${node} -e "console.error('second ran')" && exit 0`],
      reports: ["reports/*.xml"],
    });

    expect(report.measures.overall.tests).toMatchObject({ total: 3, failed: 2 });

    expect(messages[0]).toMatch(
      /^warning: ".*" exited with code 3 after \d+\.\d s; the analysis goes on .*Last output:\nwrote 2 failure\(s\)/s,
    );

    expect(messages[1]).toMatch(/^info: .*second ran.* succeeded/);
    expect(report.qualityGate.conditions.find((c) => c.metric === "testFailures")?.status).toBe("failed");
  }, 60_000);

  it("warns about reports the commands did not rewrite", async () => {
    utimesSync(path.join(root, "reports/junit.xml"), new Date(2020, 0, 1), new Date(2020, 0, 1));
    const { report } = await run({ run: "echo nothing to do", reports: ["reports/*.xml"] });

    expect(report.diagnostics.map((d) => d.message)).toContain(
      "1 test report(s) were not rewritten by tests.run and may be stale: reports/junit.xml",
    );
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
