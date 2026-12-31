import { describe, expect, it } from "vitest";
import plugin, { analyzeProperties } from "../src/index.ts";

/** Analyses a snippet with every rule of the plugin enabled. */
const analyze = (content: string) =>
  analyzeProperties({
    file: { path: "app.properties", absolutePath: "/app.properties", language: "properties" },
    content,
    rules: plugin.rules.map((r) => ({ id: r.id, params: {} })),
  });

describe("the properties plugin", () => {
  it("raises each rule on its noncompliant example, and not on its compliant one", () => {
    for (const rule of plugin.rules) {
      const ruleIds = (code: string) => analyze(code).issues.map((i) => i.ruleId);

      expect(ruleIds(rule.noncompliantExample ?? "")).toContain(rule.id);
      expect(ruleIds(rule.compliantExample ?? "")).not.toContain(rule.id);
    }
  });

  it("reports a duplicate key where it is defined again", () => {
    const [issue] = analyze("a=1\n# comment\n  a = 2\n").issues;

    expect(issue?.range).toEqual({ startLine: 3, startColumn: 3, endLine: 3, endColumn: 4 });
    expect(issue?.message).toContain("line 1");
  });

  it("reads continued values and escaped separators", () => {
    const result = analyze("path=one\\\n  two\nkey\\=with\\:separators=x\n");

    expect(result.issues).toEqual([]);
    expect(result.codeLines).toEqual([1, 2, 3]);
    expect(result.measures.statements).toBe(2);
  });

  it("measures lines, code and comments (a final line break does not start a line)", () => {
    expect(analyze("# settings\n! legacy comment\n# ------\n\nname=qualis\n").measures).toMatchObject({
      lines: 5,
      ncloc: 1,
      commentLines: 2,
    });
  });

  it("honours suppression comments", () => {
    const content = "a=1\n# qualis-ignore-next-line properties:duplicate-key -- kept on purpose\na=2\n";

    expect(analyze(content).issues).toEqual([]);
  });
});
