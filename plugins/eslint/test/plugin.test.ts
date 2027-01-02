import path from "node:path";
import { describe, expect, it } from "vitest";
import createPlugin from "../src/index.js";
import { writeProject } from "./project.js";

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, types: [] }, include: ["src"] });

/** Analyses one file of a project with the given rules (the default ones when left out). */
async function analyze(files: Record<string, string>, target: string, ruleIds?: string[]) {
  const root = writeProject(files);
  const plugin = createPlugin();
  const file = { path: target, absolutePath: path.join(root, target), language: "typescript" };
  const enabled = ruleIds ?? plugin.rules.filter((r) => r.enabledByDefault).map((r) => r.id);
  const rules = enabled.map((id) => ({ id, params: {} }));
  const log: string[] = [];

  await plugin.prepare?.({
    baseDir: root,
    files: [file],
    rules,
    options: {},
    log: { log: (level, message) => void log.push(`${level}: ${message}`) },
  });

  const request = { file, content: files[target] ?? "", rules };

  return { plugin, request, log, ...(await plugin.analyzeFile(request)) };
}

describe("messages of ESLint", () => {
  it("become diagnostics when a file cannot be parsed", async () => {
    const { issues, diagnostics } = await analyze({ "a.js": "const a = ;\n" }, "a.js");

    expect(issues).toEqual([]);
    expect(diagnostics).toEqual([{ level: "warning", message: "ESLint: Parsing error: Unexpected token ; (line 1)" }]);
  });

  it("become diagnostics when they come from no rule", async () => {
    const { diagnostics } = await analyze({ "a.js": "// eslint-disable-next-line no-undef\nexport {};\n" }, "a.js");

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics?.[0]?.message).toContain("Unused eslint-disable directive");
  });

  it("are left out for rules that were not asked for or are not of the pack", async () => {
    const code = "/* eslint other/rule: 2 */\ndebugger;\nfoo();\n";
    const { issues } = await analyze({ "a.js": code }, "a.js", ["eslint:no-undef"]);

    expect(issues.map((i) => i.ruleId)).toEqual(["eslint:no-undef"]);
  });
});

describe("type information", () => {
  it("is left out for a file outside of the TypeScript project", async () => {
    const files = {
      "tsconfig.json": TSCONFIG,
      "src/a.ts": "",
      "other/b.ts": "async function f() { await 1; }\nvoid f;\ndebugger;",
    };
    const { issues, diagnostics } = await analyze(files, "other/b.ts");

    expect(issues.map((i) => i.ruleId)).toEqual(["eslint:no-debugger"]);

    expect(diagnostics).toEqual([
      { level: "info", message: "Not part of a TypeScript project: type-aware ESLint rules skipped." },
    ]);
  });

  it("is said to be missing without a tsconfig.json", async () => {
    const { log } = await analyze({ "a.ts": "" }, "a.ts");

    expect(log).toEqual(["info: No tsconfig.json found: type-aware ESLint rules are skipped."]);
  });

  it("lists the first missing packages, whatever the rules asked for", async () => {
    const code = ["a", "b", "c", "d", "e", "f", "g"].map((name) => `import "${name}";`).join("\n");
    const { log } = await analyze({ "tsconfig.json": TSCONFIG, "src/a.ts": code }, "src/a.ts", ["eslint:no-undef"]);

    expect(log).toHaveLength(1);
    expect(log[0]).toContain("cannot find 7 package(s): a, b, c, d, e and 2 more. Install");
    expect(log[0]).toMatch(/so the rules that report any would be wrong\.$/);
  });
});

describe("the end of an analysis", () => {
  it("lets go of the linters", async () => {
    const { plugin, request } = await analyze({ "a.js": "" }, "a.js");

    await plugin.dispose?.();

    await expect(plugin.analyzeFile(request)).rejects.toThrow("The ESLint rule pack is not prepared");
  });
});

describe("rules of the pack", () => {
  const { rules } = createPlugin();
  const rule = (id: string) => rules.find((r) => r.id === id);

  it("take their type, severity and effort from ESLint", () => {
    expect(rule("eslint:no-eval")).toMatchObject({ type: "vulnerability", severity: "critical", effortMinutes: 30 });
    expect(rule("eslint:no-dupe-keys")).toMatchObject({ type: "bug", severity: "major", effortMinutes: 10 });
    expect(rule("eslint:no-unused-vars")).toMatchObject({ type: "code-smell", severity: "minor", effortMinutes: 5 });
  });

  it("say which Qualis rule they overlap with", () => {
    expect(rule("eslint:no-eval")?.rationale).toMatch(
      /MITRE classifies the underlying weakness as CWE-95\. When this rule is enabled it replaces `typescript:no-eval`/,
    );

    expect(rule("eslint:ts-no-deprecated")?.rationale).toMatch(
      /It overlaps with `typescript:deprecated-api`, so it is disabled/,
    );

    expect(rule("eslint:no-undef")?.rationale).toMatch(/examples on the linked page\. $/);
  });

  it("say when they need type information", () => {
    expect(rule("eslint:ts-no-floating-promises")).toMatchObject({
      languages: ["typescript"],
      tags: ["eslint", "typescript-eslint", "type-aware", "cwe-755"],
    });

    expect(rule("eslint:ts-no-floating-promises")?.exceptions).toContain("Requires type information");
    expect(rule("eslint:no-undef")?.exceptions).toBeUndefined();
  });
});
