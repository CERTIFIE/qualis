import { describe, expect, it } from "vitest";
import { lint } from "./project.js";

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, target: "es2022", lib: ["es2022", "dom"] } });

const SHAPE = "type Shape = 'circle' | 'square';\nexport function area(s: Shape) {\n";

/** A rule, code it reports and code it accepts. */
const CASES: [id: string, reported: string, accepted: string][] = [
  ["array-callback-return", "[1].map((n) => { if (n) return n; });", "[1].map((n) => { return n; });"],
  ["consistent-return", "function f(a) { if (a) return 1; }", "function f(a) { if (a) return 1; return 2; }"],
  ["no-extend-native", "Array.prototype.last = 1;", "class List extends Array { last = 1; }"],
  ["no-promise-executor-return", "new Promise((r) => r(1));", "new Promise((r) => { r(1); });"],
  ["no-template-curly-in-string", "const a = 'Hi ${name}';", "const a = `Hi ${1}`;"],
  ["no-unreachable-loop", "while (a) { f(); break; }", "while (a) { f(); }"],
  [
    "require-atomic-updates",
    "let total = 0; async function add(f) { total = total + (await f()); }",
    "let total = 0; async function add(f) { const n = await f(); total += n; }",
  ],
  ["ts-require-array-sort-compare", "export const a = [10, 9].sort();", "export const a = ['b', 'a'].sort();"],
  ["no-nested-ternary", "const a = b ? 1 : c ? 2 : 3;", "const a = b ? 1 : 2;"],
  ["no-shadow", "const a = 1; function f(a) { return a; }", "const a = 1; function f(b) { return b; }"],
  ["ts-no-shadow", "const a = 1; export function f(a: number) { return a; }", "export const f = (a: number) => a;"],
  ["no-empty-function", "function f() {}", "function f() { /* nothing to close */ }"],
  [
    "ts-no-empty-function",
    "export function f() {}",
    "export class A { private constructor() {} } export class B { constructor(private c: number) {} }",
  ],
  ["no-console", "console.log(1);", "log(1);"],
  ["no-magic-numbers", "const a = b * 86400;", "const DAY = 86400; const a = b[3] * 2;"],
  ["ts-no-magic-numbers", "export const a = Date.now() * 86400;", "export class A { private readonly day = 86400; }"],
  [
    "ts-prefer-optional-chain",
    "export const f = (a?: { b: string }) => a && a.b;",
    "export const f = (a?: { b: string }) => a?.b;",
  ],
  [
    "react-hooks-rules-of-hooks",
    "import { useState } from 'react'; function A({ b }) { if (b) { useState(1); } return null; }",
    "import { useState } from 'react'; function A() { useState(1); return null; }",
  ],
  [
    "react-hooks-exhaustive-deps",
    "import { useEffect } from 'react'; function A({ b }) { useEffect(() => { f(b); }, []); return null; }",
    "import { useEffect } from 'react'; function A({ b }) { useEffect(() => { f(b); }, [b]); return null; }",
  ],
  [
    "ts-switch-exhaustiveness-check",
    `${SHAPE}switch (s) { case 'circle': return 1; }\nreturn 0; }`,
    `${SHAPE}switch (s) { case 'circle': return 1; case 'square': return 2; } }`,
  ],
];

describe("the rules added to the recommended ones", () => {
  it.each(CASES)("%s reports the mistake and nothing else", async (id, reported, accepted) => {
    const run = async (code: string) => {
      const file = id.startsWith("ts-") ? "a.ts" : "a.js";
      const { issues } = await lint({ [file]: code, "tsconfig.json": TSCONFIG }, file, [`eslint:${id}`]);

      return issues.map((issue) => issue.ruleId);
    };

    expect(await run(reported)).toContain(`eslint:${id}`);
    expect(await run(accepted)).not.toContain(`eslint:${id}`);
  });
});

describe("the rules about the hooks of React", () => {
  const code = "function A({ b }) { if (b) { useCache(1); } return null; }";
  const reported = async (files: Record<string, string>) => {
    const { issues } = await lint({ "web/src/a.js": code, ...files }, "web/src/a.js");

    return issues.filter((issue) => issue.ruleId === "eslint:react-hooks-rules-of-hooks").length;
  };

  it("run on the files of a project with React", async () => {
    expect(await reported({ "web/package.json": '{ "dependencies": { "react": "^19.0.0" } }' })).toBe(1);
  });

  it("do not run where React is not used", async () => {
    expect(await reported({ "package.json": '{ "dependencies": { "express": "^5.0.0" } }' })).toBe(0);
  });
});
