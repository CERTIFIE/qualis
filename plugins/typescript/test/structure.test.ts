import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

/** Analyses a snippet without type information. */
const analyze = (lines: string[], ext = ".ts") => analyzeSnippet(lines.join("\n"), { ext, typeCheck: false });

/** The functions of a snippet, as "kind name". */
const functionsOf = async (lines: string[]) =>
  (await analyze(lines)).functions?.map((f) => `${f.kind} ${f.name}`) ?? [];

/** The cognitive complexity of the first function of a snippet. */
const cognitiveOf = async (code: string) => (await analyze([code])).functions?.[0]?.cognitiveComplexity;

describe("functions", () => {
  it("names them after what holds them", async () => {
    const names = await functionsOf([
      "function a() { function inner() {} }",
      "namespace N { function b() {} }",
      "const c = () => 1;",
      "const d = { e() {}, f: () => 1, get g() { return 1; }, set g(v) {} };",
      "call({ h() {} });",
      "class I { constructor() {} j() {} get k() { return 1; } set k(v) {} l = () => 1; #m() {} }",
      "export default class { n() {} }",
      "const O = class P { q() {} };",
      "module.exports = function () {};",
      "call(() => 1);",
      "call(function r() {});",
      "declare function s(): void;",
      "const { t } = () => 1;",
    ]);

    expect(names).toEqual([
      "function a",
      "local-function inner",
      "function b",
      "lambda c",
      "method d.e",
      "lambda f",
      "accessor d.get g",
      "accessor d.set g",
      "method h",
      "constructor I.constructor",
      "method I.j",
      "accessor I.get k",
      "accessor I.set k",
      "lambda l",
      "method I.#m",
      "method <class>.n",
      "method P.q",
      "lambda module.exports",
      "lambda <anonymous>",
      "lambda r",
      "lambda { t }",
    ]);
  });

  it("measures the nesting without the functions inside", async () => {
    const { functions } = await analyze([
      "function f() {",
      "  for (;;) { if (a) { try { switch (b) { default: } } catch {} } else if (c) { while (d) {} } }",
      "  const g = () => { if (a) { if (b) {} } };",
      "}",
      "const h = () => a;",
    ]);

    expect(functions?.map((f) => f.maxNestingDepth)).toEqual([4, 2, 0]);
  });

  it("adds the code outside functions to the totals of the file", async () => {
    const { measures } = await analyze([
      "if (a && b) { c(); }",
      "const f = () => { if (a) { return () => (a ? 1 : 2); } };",
      "for (const x of y) { z ||= x ?? 1; }",
    ]);

    expect(measures).toMatchObject({ functions: 2, complexity: 9, cognitiveComplexity: 7 });
  });
});

describe("cognitive complexity", () => {
  it.each([
    ["calls to itself", "function f() { f(); this.f(); a.f(); g(); f; }", 2],
    ["methods calling themselves", "class A { f() { this.f(); f(); } }", 2],
    ["lambdas calling themselves", "const f = () => f();", 1],
    ["no name to call", "call(() => call());", 0],
    ["labels only", "function f() { L: for (;;) { break; continue L; } }", 2],
    ["loops in loops", "function f() { for (const a of b) { for (const c in d) { do {} while (e); } } }", 6],
    ["the head of a loop outside its nesting", "function f() { while (a ? b : c) {} }", 2],
    ["catch and its content", "function f() { try {} catch { if (a) {} } }", 3],
    ["nested functions", "function f() { g(() => { if (a) {} }); }", 2],
    ["one sequence through parentheses", "function f() { return a && (b && c) && d; }", 1],
    ["changes of operator", "function f() { return a && (b || c) && d; }", 3],
    ["separate sequences", "function f() { return a && !(b && c); }", 2],
    ["conditions in branches", "function f() { return a ? (b ? 1 : 2) : c ? 3 : 4; }", 5],
  ])("counts %s", async (_name, code, expected) => {
    expect(await cognitiveOf(code)).toBe(expected);
  });
});

describe("lines and tokens", () => {
  it("reads JSX text and the comments around it", async () => {
    const result = await analyze(
      [
        "/** Doc. */",
        "const a = (",
        "  <p>",
        "    {/* inside */}",
        "    text // not a comment",
        "  </p>",
        "); // after",
        "// end",
      ],
      ".tsx",
    );

    expect(result.measures).toMatchObject({ lines: 8, ncloc: 6, commentLines: 4 });
    expect(result.cpdTokens?.map((t) => t.image)).toContain("p");
  });

  it("leaves out blank lines inside tokens", async () => {
    const { codeLines } = await analyze(["const a = `one", "", "three`;", "", "/* one", "", "three */"]);

    expect(codeLines).toEqual([1, 3]);
  });

  it("leaves imports and re-exports out of the duplication tokens", async () => {
    const { cpdTokens } = await analyze([
      'import a from "a";',
      "one();",
      'import b = require("b");',
      'export * from "c";',
      "export { d };",
    ]);

    expect(cpdTokens?.map((t) => t.image)).toEqual(["one", "(", ")", ";", "export", "{", "d", "}", ";"]);
  });

  it("counts no line of imports, types and signatures", async () => {
    const { executableLines } = await analyze([
      'import type { A } from "a";',
      'import { type B, c } from "b";',
      'import type D = require("d");',
      'import E = require("e");',
      'export type { F } from "f";',
      "export { type A as G };",
      "declare const h: number;",
      "abstract class I {",
      "  abstract j(): void;",
      "  k(a: string): void;",
      "  k(a: unknown) {}",
      "  [key: string]: unknown;",
      "  constructor(a: string);",
      "  constructor() {}",
      "}",
      "function l<",
      "  T",
      ">(): void;",
      "class M implements",
      "  N {}",
      "class O extends",
      "  P<string> {}",
      "interface Q {}",
      "type R = 1;",
    ]);

    expect(executableLines).toEqual([]);
  });

  it("counts the lines a coverage tool based on statements counts", async () => {
    const { executableLines } = await analyze([
      '"use strict";',
      "export const total = (items: Item[]) =>",
      "  items.reduce((sum, item) => sum + item.price, 0);",
      "export class Cart {",
      "  private items: Item[];",
      "  static readonly LIMIT = 10;",
      "  constructor(",
      "    plain: string,",
      "    private readonly owner: string,",
      "  ) {}",
      "  add(",
      "    item: Item,",
      "  ) {",
      "    if (this.items.length < Cart.LIMIT) {",
      "      this.items.push({",
      "        ...item,",
      "      });",
      "    } else {",
      '      throw new Error("full");',
      "    }",
      "  }",
      "}",
      "let empty: string;",
      "const rows = [1, 2].map((n) => {",
      "  return n;",
      "});",
      "declare namespace N {",
      "  const hidden = 1;",
      "}",
      "for (const row of rows) console.log(row);",
      "export default rows;",
    ]);

    expect(executableLines).toEqual([2, 3, 6, 9, 14, 15, 19, 24, 25, 30]);
  });
});
