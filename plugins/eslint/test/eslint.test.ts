import path from "node:path";
import { describe, expect, it } from "vitest";
import { SchemaValidator } from "@qualis/core";
import createTypeScriptPlugin from "@qualis/plugin-typescript";
import createPlugin from "../src/index.js";
import { writeProject } from "./project.js";

const validate = SchemaValidator.validate.bind(SchemaValidator);
const silent = { log: () => undefined };

async function lint(files: Record<string, string>, target: string) {
  const root = writeProject(files);
  const plugin = createPlugin();
  const file = {
    path: target,
    absolutePath: path.join(root, target),
    language: target.endsWith(".js") ? "javascript" : "typescript",
  };

  await plugin.prepare?.({ baseDir: root, files: [file], rules: [], options: {}, log: silent });
  const rules = plugin.rules.filter((r) => r.enabledByDefault).map((r) => ({ id: r.id, params: {} }));

  return plugin.analyzeFile({ file, content: files[target] ?? "", rules });
}

describe("ESLint rule pack", () => {
  const plugin = createPlugin();

  it("publishes a valid rule-pack manifest with a source for every rule", () => {
    const manifest = Object.fromEntries(Object.entries(plugin).filter(([, value]) => typeof value !== "function"));

    expect(validate("plugin-manifest", manifest).errors).toEqual([]);
    expect(plugin.kind).toBe("rule-pack");
    const sourced = /^https:\/\/(eslint\.org|typescript-eslint\.io)\//;

    expect(plugin.rules.filter((rule) => !sourced.test(rule.references[0]?.url ?? "")).map((rule) => rule.id)).toEqual(
      [],
    );
  });

  it("refuses to analyse a file before prepare, with the reason", async () => {
    const fresh = createPlugin();
    const request = {
      file: { path: "a.js", absolutePath: "/virtual/a.js", language: "javascript" },
      content: "",
      rules: [],
    };

    await expect(fresh.analyzeFile(request)).rejects.toThrow(
      "The ESLint rule pack is not prepared: the host calls prepare before analyzeFile",
    );
  });

  it("supersedes only rules that exist in the TypeScript plugin", () => {
    const ts = new Set(createTypeScriptPlugin().rules.map((r) => r.id));
    const superseded = plugin.rules.flatMap((r) => r.supersedes ?? []);

    expect(superseded.length).toBeGreaterThan(5);

    expect(superseded.filter((id) => !ts.has(id))).toEqual([]);
  });

  it("classifies eval rules as vulnerabilities with CWE-95", () => {
    const rule = plugin.rules.find((r) => r.id === "eslint:no-eval")!;

    expect(rule).toMatchObject({ type: "vulnerability", severity: "critical", supersedes: ["typescript:no-eval"] });
    expect(rule.references.map((r) => r.id)).toContain("CWE-95");
  });

  it("disables overlapping rules that cannot replace the Qualis rule everywhere", () => {
    const rules = ["eslint:no-dupe-keys", "eslint:no-new-func", "eslint:ts-no-floating-promises"].map((id) =>
      plugin.rules.find((r) => r.id === id)!,
    );

    expect(rules.map((r) => ({ id: r.id, on: r.enabledByDefault, supersedes: r.supersedes }))).toEqual(
      rules.map((r) => ({ id: r.id, on: false, supersedes: undefined })),
    );
  });

  it("reports JavaScript problems with 1-based ranges", async () => {
    const result = await lint({ "a.js": "const a = 1;\ndebugger;\nfoo();\n" }, "a.js");

    expect(result.issues.map((i) => `${i.ruleId}@${i.range.startLine}:${i.range.startColumn}`)).toEqual([
      "eslint:no-debugger@2:1",
      "eslint:no-undef@3:1",
    ]);
  });

  it("runs type-aware rules when a tsconfig.json exists", async () => {
    const files = {
      "tsconfig.json": JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, target: "ES2022", module: "NodeNext" },
        include: ["src"],
      }),
      "src/x.ts": "export async function f(): Promise<number> {\n  return 1;\n}\n",
    };
    const typed = await lint(files, "src/x.ts");

    expect(typed.issues.map((i) => i.ruleId)).toContain("eslint:ts-require-await");
    const untyped = await lint({ "src/x.ts": files["src/x.ts"] }, "src/x.ts");

    expect(untyped.issues.map((i) => i.ruleId)).not.toContain("eslint:ts-require-await");
  });
});

describe("missing dependencies", () => {
  const app = [
    'import { createHash } from "node:crypto";',
    'import express from "express";',
    "",
    "export function hash(value: string): string {",
    '  return createHash("sha256").update(value).digest("hex");',
    "}",
    "",
    "export function start(): void {",
    "  const app = express();",
    '  app.get("/", (_req, res) => res.send(hash(process.env["X"] ?? "")));',
    "}",
    "",
  ].join("\n");
  const tsconfig = JSON.stringify({ compilerOptions: { strict: true, module: "nodenext" } });

  async function run(files: Record<string, string>, options: Record<string, unknown> = {}) {
    const root = writeProject(files);
    const plugin = createPlugin();
    const file = { path: "src/app.ts", absolutePath: path.join(root, "src/app.ts"), language: "typescript" };
    const rules = plugin.rules.filter((r) => r.enabledByDefault).map((r) => ({ id: r.id, params: {} }));
    const logs: string[] = [];

    await plugin.prepare?.({
      baseDir: root,
      files: [file],
      rules,
      options,
      log: { log: (level, message) => void logs.push(`${level}: ${message}`) },
    });

    const result = await plugin.analyzeFile({ file, content: files["src/app.ts"] ?? "", rules });

    return { issues: result.issues.map((i) => i.ruleId), warnings: logs.filter((l) => l.startsWith("warning")) };
  }

  it("warns once and skips the rules that report any when imports cannot be resolved", async () => {
    const { issues, warnings } = await run({ "tsconfig.json": tsconfig, "src/app.ts": app });

    expect(issues.filter((i) => i.includes("no-unsafe"))).toEqual([]);
    expect(warnings).toHaveLength(1);

    expect(warnings[0]).toMatch(
      /cannot find 2 package\(s\): express, @types\/node\. Install the project's dependencies/,
    );

    expect(warnings[0]).toMatch(/eslint:ts-no-unsafe-call/);
  });

  it("reports the unsafe uses when the check is disabled (what the warning prevents)", async () => {
    const { issues, warnings } = await run(
      { "tsconfig.json": tsconfig, "src/app.ts": app },
      { dependencyCheck: false },
    );

    expect(warnings).toEqual([]);
    expect(issues.filter((i) => i.includes("no-unsafe")).length).toBeGreaterThan(5);
  });

  it("keeps every rule when the dependencies are installed", async () => {
    const installed = {
      "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, module: "nodenext", types: [] } }),
      "node_modules/lib/package.json": JSON.stringify({ name: "lib", types: "index.d.ts" }),
      "node_modules/lib/index.d.ts": "export declare function value(): number;\n",
      "src/app.ts": 'import { value } from "lib";\n\nexport const doubled: number = value() * 2;\n',
    };
    const { issues, warnings } = await run(installed);

    expect(warnings).toEqual([]);
    expect(issues).toEqual([]);
  });
});
