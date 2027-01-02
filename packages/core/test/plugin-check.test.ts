import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { PluginCheck } from "../src/plugins/plugin-check.js";

const dir = mkdtempSync(path.join(tmpdir(), "qualis-plugin-check-"));
const EXAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../docs/examples");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A plugin module for `.txt` files whose `analyzeFile` body is `analysis`, with one rule. */
function txtPlugin(name: string, analysis: string, rule: Record<string, unknown> = {}): string {
  const file = path.join(dir, `${name}.mjs`);
  const definition = {
    id: "txt:todo",
    name: "No TODO",
    languages: ["txt"],
    type: "code-smell",
    severity: "minor",
    tags: [],
    enabledByDefault: true,
    effortMinutes: 1,
    description: "Reports TODO.",
    rationale: "A TODO is unfinished work.",
    references: [{ publisher: "MITRE", title: "CWE-546", url: "https://cwe.mitre.org/data/definitions/546.html" }],
    noncompliantExample: "TODO fix",
    compliantExample: "done",
    ...rule,
  };

  writeFileSync(
    file,
    `export default {
  apiVersion: 1, id: "txt", name: "Text", version: "1.0.0",
  languages: [{ id: "txt", name: "Text", extensions: [".txt"] }],
  rules: [${JSON.stringify(definition)}],
  analyzeFile({ file, content, rules }) { ${analysis} },
};\n`,
  );

  return file;
}

const GOOD = `
  const lines = content.split("\\n");
  const issues = [];
  lines.forEach((text, i) => {
    const at = text.indexOf("TODO");
    if (at >= 0 && rules.some((r) => r.id === "txt:todo")) {
      issues.push({ ruleId: "txt:todo", message: "TODO", range: { startLine: i + 1, startColumn: at + 1, endLine: i + 1, endColumn: at + 5 } });
    }
  });
  return { issues, measures: { lines: lines.length, ncloc: lines.length, commentLines: 0, functions: 0, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 } };`;

const check = (module: string) => new PluginCheck({ module }, { baseDir: dir }).run();

describe("PluginCheck", () => {
  it("passes a plugin that keeps the contract", async () => {
    const report = await check(txtPlugin("good", GOOD));

    expect(report.findings).toEqual([]);
    expect(report.checked).toEqual(["txt:todo"]);
  });

  it("gives a rule the files its example names", async () => {
    const several = { noncompliantExample: "# a.txt\ndone\n# sub/b.txt\nTODO\n# c.json\n{}", compliantExample: "ok" };
    const files = `if (!rules.length || !/^(a|sub.b|example)\\.txt$/.test(file.path)) { throw new Error(file.path); }`;
    const plugin = txtPlugin("several", files + GOOD, several);

    expect((await check(plugin)).findings).toEqual([]);

    expect((await check(txtPlugin("none", GOOD, { noncompliantExample: "# a.txt\n# b.txt" }))).findings).toHaveLength(
      1,
    );
  });

  it("finds a rule whose noncompliant example raises nothing", async () => {
    const report = await check(txtPlugin("silent", GOOD, { noncompliantExample: "all fine" }));

    expect(report.findings.map((f) => f.message)).toEqual([
      "txt:todo: its noncompliant example raises no txt:todo issue",
    ]);
  });

  it("finds a rule without an example", async () => {
    const report = await check(txtPlugin("bare", GOOD, { noncompliantExample: undefined }));

    expect(report.findings.map((f) => f.message)).toEqual(["txt:todo: no noncompliant example to run"]);
  });

  it("finds measures and ranges that break the invariants", async () => {
    const report = await check(
      txtPlugin(
        "broken",
        `return {
          issues: [{ ruleId: "txt:todo", message: "x", range: { startLine: 9, startColumn: 1, endLine: 9, endColumn: 2 } },
                   { ruleId: "txt:other", message: "y", range: { startLine: 1, startColumn: 3, endLine: 1, endColumn: 2 } }],
          measures: { lines: 1, ncloc: 2, commentLines: 0, functions: 1, classes: 0, statements: 0, complexity: 0, cognitiveComplexity: 0 },
          codeLines: [1],
          functions: [],
        };`,
      ),
    );

    expect(new Set(report.findings.map((f) => f.message.replace(/^txt:todo( \([a-z]+ example\))?: /, "")))).toEqual(
      new Set([
        "ncloc (2) is above lines (1)",
        "codeLines has 1 lines, ncloc says 2",
        "functions lists 0 functions, measures.functions says 1",
        "an issue of txt:todo is outside the content (line 9 of 1)",
        "an issue of txt:other is outside the content (end before start at 1:3)",
        "an issue of txt:other, a rule the request did not enable",
        "its compliant example raises txt:todo",
      ]),
    );
  });

  it("finds an analysis that changes from one run to the next", async () => {
    const report = await check(
      txtPlugin(
        "random",
        `${GOOD.replace("return {", "return { diagnostics: [{ level: 'info', message: String(Math.random()) }],")}`,
      ),
    );

    expect(report.findings.map((f) => f.message)).toContain(
      "txt:todo (noncompliant example): the same content gave two different results",
    );
  });

  it("reports a plugin that cannot be loaded", async () => {
    const report = await check(path.join(dir, "missing.mjs"));

    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.message).toMatch(/^The plugin cannot be loaded: /);
  });

  it("passes the example of the TypeScript tutorial", async () => {
    const report = await check(path.join(EXAMPLES, "properties-plugin/src/index.ts"));

    expect(report.findings).toEqual([]);
    expect(report.checked).toEqual(["properties:duplicate-key", "properties:trailing-whitespace"]);
  });
});
