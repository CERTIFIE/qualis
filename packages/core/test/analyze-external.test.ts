import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Analyzer, SchemaValidator } from "../src/index.js";
import { CLI_DIR, write } from "./analyze-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const validate = SchemaValidator.validate.bind(SchemaValidator);

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-external-"));
  write(root, "src/app.ts", "export function run(code: string) {\n  return eval(code);\n}\n");
  write(root, "src/app.test.ts", "export const value = 1;\n");
  write(root, "src/tool.py", "print(1)\n");
  const abs = (file: string) => path.join(root, file);

  write(
    root,
    "reports/eslint.json",
    JSON.stringify([
      {
        filePath: abs("src/app.ts"),
        messages: [
          {
            ruleId: "react-hooks/exhaustive-deps",
            severity: 1,
            message: "Missing dependency",
            line: 1,
            column: 8,
            endLine: 1,
            endColumn: 11,
          },
          { ruleId: "no-console", severity: 2, message: "Unexpected console statement", line: 2, column: 3 },
          { ruleId: "no-eval", severity: 2, message: "eval can be harmful", line: 2, column: 10 },
          {
            ruleId: "@next/next/no-img-element",
            severity: 2,
            message: "Definition for rule '@next/next/no-img-element' was not found.",
            line: 3,
            column: 1,
          },
        ],
      },
      {
        filePath: abs("src/app.test.ts"),
        messages: [
          { ruleId: "no-console", severity: 2, message: "Unexpected console statement", line: 1, column: 1 },
          { ruleId: null, fatal: true, severity: 2, message: "Parsing error", line: 1, column: 1 },
        ],
      },
      {
        filePath: abs("src/tool.py"),
        messages: [{ ruleId: "no-console", severity: 2, message: "x", line: 1, column: 1 }],
      },
      {
        filePath: "/elsewhere/other.ts",
        messages: [{ ruleId: "no-console", severity: 2, message: "x", line: 1, column: 1 }],
      },
    ]),
  );

  write(
    root,
    "reports/semgrep.sarif",
    JSON.stringify({
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "Semgrep OSS",
              rules: [
                {
                  id: "js.eval-injection",
                  shortDescription: { text: "Eval with user input" },
                  helpUri: "https://semgrep.dev/r/js.eval-injection",
                  properties: { tags: ["security", "CWE-95"] },
                  messageStrings: { default: { text: "Input {0} reaches eval" } },
                },
              ],
            },
          },
          originalUriBaseIds: { SRCROOT: { uri: pathToFileURL(root + "/").href } },
          results: [
            {
              ruleId: "js.eval-injection",
              ruleIndex: 0,
              level: "error",
              message: { id: "default", arguments: ["code"] },
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: "src/app.ts", uriBaseId: "SRCROOT" },
                    region: { startLine: 2, startColumn: 10, endColumn: 20 },
                  },
                },
              ],
            },
            {
              ruleId: "js.eval-injection",
              level: "error",
              message: { text: "suppressed" },
              suppressions: [{ kind: "inSource" }],
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: "src/app.ts", uriBaseId: "SRCROOT" },
                    region: { startLine: 1 },
                  },
                },
              ],
            },
            {
              ruleId: "js.eval-injection",
              level: "error",
              message: { text: "stale" },
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: "src/app.ts", uriBaseId: "SRCROOT" },
                    region: { startLine: 99 },
                  },
                },
              ],
            },
          ],
        },
      ],
    }),
  );
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = (config: object) => {
  writeFileSync(
    path.join(root, "qualis.config.json"),
    JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, ...config }),
  );

  return analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
};

describe("external issues (1 of 2)", () => {
  it("imports SARIF and ESLint JSON reports as issues of external rules", async () => {
    const report = await run({
      externalIssues: { reports: ["reports/*"], types: { "external:eslint:no-con*": "bug" } },
      rules: { "external:eslint:react-hooks/exhaustive-deps": "critical" },
    });

    expect(validate("report", report).errors).toEqual([]);
    expect(report.externalIssueReports).toEqual(["reports/eslint.json", "reports/semgrep.sarif"]);
    const external = report.issues
      .filter((i) => i.ruleId.startsWith("external:"))
      .map((i) => `${i.path}:${i.range.startLine}:${i.ruleId}:${i.type}:${i.severity}`);

    expect(external).toEqual([
      "src/app.test.ts:1:external:eslint:no-console:bug:major",
      "src/app.ts:1:external:eslint:react-hooks/exhaustive-deps:code-smell:critical",
      "src/app.ts:2:external:eslint:no-console:bug:major",
      "src/app.ts:2:external:semgrep-oss:js.eval-injection:security-hotspot:major",
    ]);

    // no-eval is reported by Qualis on the same line: the ESLint copy is dropped.
    expect(
      report.issues.filter((i) => i.path === "src/app.ts" && i.range.startLine === 2).map((i) => i.ruleId),
    ).toContain("typescript:no-eval");

    expect(report.issues.find((i) => i.ruleId.endsWith("js.eval-injection"))!.message).toBe("Input code reaches eval");
    const semgrep = report.rules.find((r) => r.id === "external:semgrep-oss:js.eval-injection")!;

    expect(semgrep).toMatchObject({
      plugin: "external",
      name: "Eval with user input",
      languages: ["typescript"],
      external: { tool: "Semgrep OSS", ruleId: "js.eval-injection" },
    });

    expect(semgrep.references[0].url).toBe("https://semgrep.dev/r/js.eval-injection");
    expect(report.rules.find((r) => r.id === "external:eslint:no-console")!.scope).toBe("all");
    const messages = report.diagnostics.map((d) => d.message).join("\n");

    expect(messages).toContain("ESLint could not parse 1 file(s)");
    expect(messages).toContain("ESLint rules the configuration does not define (@next/next/no-img-element)");
    expect(messages).toContain("Imported 4 external issue(s) from 2 report(s); left out: 1 already reported by Qualis");
    expect(messages).toContain("1 external issue(s) on files that are not analysed were ignored");
    expect(messages).toContain("1 external issue(s) on files outside the project were ignored");
    expect(messages).toContain("1 external issue(s) point past the end of their file");
  }, 60_000);
});

describe("external issues (2 of 2)", () => {
  it("applies rule settings and scopes to external rules", async () => {
    const report = await run({
      externalIssues: { reports: ["reports/eslint.json"], effortMinutes: 2 },
      rules: {
        "external:eslint:react-hooks/exhaustive-deps": "off",
        "external:eslint:no-console": { exclude: ["src/app.ts"], scope: "all" },
      },
    });

    expect(report.diagnostics.some((d) => d.message.includes("Unknown rule"))).toBe(false);
    const external = report.issues.filter((i) => i.ruleId.startsWith("external:"));

    expect(external.map((i) => `${i.path}:${i.ruleId}:${i.effortMinutes}`)).toEqual([
      "src/app.test.ts:external:eslint:no-console:2",
    ]);

    expect(report.rules.some((r) => r.id === "external:eslint:react-hooks/exhaustive-deps")).toBe(false);
    // By default code smells of external tools, like those of Qualis, skip test code.
    const defaults = await run({ externalIssues: { reports: ["reports/eslint.json"] } });

    expect(defaults.issues.filter((i) => i.ruleId === "external:eslint:no-console").map((i) => i.path)).toEqual([
      "src/app.ts",
    ]);
  }, 60_000);
});
