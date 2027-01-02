import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import createPlugin, { RULES } from "../src/index.js";

const root = mkdtempSync(path.join(tmpdir(), "qualis-modules-"));

afterAll(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;

/** The issues of one rule on a project of several files: where each is and what it says. */
async function issuesOf(id: string, files: Record<string, string>): Promise<string[]> {
  const baseDir = path.join(root, String(counter++));

  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(baseDir, name)), { recursive: true });
    writeFileSync(path.join(baseDir, name), content);
  }

  const plugin = createPlugin();
  const rules = [{ id: `typescript:${id}`, params: {} }];
  const sources = Object.keys(files)
    .filter((name) => name.endsWith(".ts") && !name.includes("node_modules"))
    .map((name) => ({ path: name, absolutePath: path.join(baseDir, name), language: "typescript" }));

  await plugin.prepare?.({ baseDir, files: sources, rules, options: {}, log: { log: () => undefined } });

  const found: string[] = [];

  for (const file of sources) {
    const { issues } = await plugin.analyzeFile({ file, content: files[file.path] ?? "", rules });

    found.push(...issues.map((issue) => `${file.path}:${issue.range.startLine} ${issue.message}`));
  }

  return found;
}

const PACKAGE = JSON.stringify({
  name: "shop",
  dependencies: { chalk: "1", "@a/b": "1" },
  devDependencies: { c: "1" },
});

/** The files that an example names in comments. */
function filesOf(example = ""): Record<string, string> {
  const parts = example.split(/^\/\/ (\S+)\n/m).slice(1);

  return Object.fromEntries(parts.flatMap((name, i) => (i % 2 === 0 ? [[name, parts[i + 1] ?? ""]] : [])));
}

const definitionOf = (id: string) => RULES.find((rule) => rule.definition.id === `typescript:${id}`)?.definition;

describe("import-cycle", () => {
  it("reports each group of files once, where its first file starts the circle", async () => {
    const files = {
      "a.ts": 'import "./e.js";\nimport { b } from "./b.js";\nexport const a = b;',
      "b.ts": 'export { c as b } from "./c.js";',
      "c.ts": 'import { a } from "./a.js";\nimport "./b.js";\nexport const c = () => a;',
      "d.ts": 'import "./d.js";\nexport const d = 1;',
      "e.ts": 'import { a } from "node:fs";\nexport const e = a;',
      "f.ts": 'import type { G } from "./g.js";\nexport interface F { g: G }',
      "g.ts": 'import { type F } from "./f.js";\nexport interface G { f: F }',
    };

    expect(await issuesOf("import-cycle", files)).toEqual([
      "a.ts:2 These files import each other: a.ts, b.ts, c.ts, a.ts.",
      "d.ts:1 These files import each other: d.ts, d.ts.",
    ]);
  });

  it("follows its examples", async () => {
    const { noncompliantExample, compliantExample } = definitionOf("import-cycle") ?? {};

    expect(await issuesOf("import-cycle", filesOf(noncompliantExample))).toHaveLength(1);
    expect(await issuesOf("import-cycle", filesOf(compliantExample))).toEqual([]);
  });
});

describe("undeclared-package", () => {
  it("reports the packages that no package.json around the file names", async () => {
    const code = [
      'import a from "left-pad/lib";',
      'import b from "chalk"; import c from "@a/b/c"; import d from "c"; import e from "shop";',
      'import f from "node:fs"; import g from "path"; import h from "fs/promises"; import i from "./i.js";',
      'export * from "@a/other";',
      'const j = await import("k"); const l = require("m");',
      'import n from "@/n"; import o from "~/o"; import p from "#p"; import q from "virtual:q"; import r from "vscode";',
      'import s from "local/s"; import t from "ambient"; import type { U } from "root";',
    ];
    const files = {
      "package.json": JSON.stringify({ devDependencies: { "@types/root": "1" } }),
      "app/package.json": PACKAGE,
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "local/*": ["./missing/*"] } } }),
      "app/ambient.ts": 'declare module "ambient" { const a: number; export default a; }',
      "app/index.ts": code.join("\n"),
      "ui/tsconfig.base.json": JSON.stringify({ compilerOptions: { paths: { "@docs/*": ["../none/*"] } } }),
      "ui/tsconfig.json": '{ "extends": "./tsconfig.base.json" /* read as TypeScript does */ }',
      "ui/index.ts": 'import a from "@docs/a"; import b from "@docz/b";',
    };

    expect((await issuesOf("undeclared-package", files)).map((issue) => issue.split(";")[0])).toEqual([
      'app/index.ts:1 "left-pad" is not in package.json',
      'app/index.ts:4 "@a/other" is not in package.json',
      'app/index.ts:5 "k" is not in package.json',
      'app/index.ts:5 "m" is not in package.json',
      'ui/index.ts:1 "@docz/b" is not in package.json',
    ]);
  });

  it("says nothing without a package.json, and survives one that cannot be read", async () => {
    expect(await issuesOf("undeclared-package", { "a.ts": 'import "b";' })).toEqual([]);
    expect(await issuesOf("undeclared-package", { "package.json": "{", "a.ts": 'import "b";' })).toEqual([]);
  });

  it("follows its examples", async () => {
    const { noncompliantExample, compliantExample } = definitionOf("undeclared-package") ?? {};

    expect(await issuesOf("undeclared-package", filesOf(noncompliantExample))).toHaveLength(1);
    expect(await issuesOf("undeclared-package", filesOf(compliantExample))).toEqual([]);
  });
});
