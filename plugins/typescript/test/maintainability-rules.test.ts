import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

const body = (lines: number) => Array.from({ length: lines }, (_, i) => `  f(${i});`);

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "duplicate-function",
    [13],
    [
      "class A {",
      "  a(x) {",
      "    f(x);",
      "    g(x);",
      "    h(x);",
      "  }",
      "  b(y) {",
      "    f(x);",
      "    g(x);",
      "    h(x);",
      "  }",
      "  get c() { return 1; }",
      "  d(x) { // the same",
      "    f(x);",
      "    g(x);",
      "    h(x);",
      "  }",
      "}",
      "class B { a(x) {",
      "    f(x);",
      "    g(x);",
      "    h(x);",
      "  } }",
    ].map((line) => line.replace(" // the same", "")),
  ],
  [
    "mergeable-if",
    [1, 3],
    [
      "if (a) if (b) f();",
      "if (a) {",
      "  if (b) { f(); }",
      "}",
      "if (a) {",
      "  // only the new ones",
      "  if (b) { f(); }",
      "}",
      "if (a) { if (b) f(); else g(); }",
      "if (a) { if (b) f(); } else g();",
      "if (a) { if (b) f(); g(); }",
    ],
  ],
  [
    "boolean-branches",
    [1, 2, 3, 4],
    [
      "function f() { if (a) return true; else return false; }",
      "function g() { if (a) { return false; } return true; }",
      "const b = a ? true : false;",
      "const c = a ? (false) : true;",
      "function h() { if (a) return true; if (b) return true; return false; }",
      "function i() { if (a) return true; return true; }",
      "function j() { if (a) return true; f(); return false; }",
      "function k() { if (a) return 1; else if (b) return true; else return false; }",
      "const d = a ? true : b; function l() { if (a) return; return false; }",
    ],
  ],
  [
    "repeated-text",
    [2],
    [
      'import a from "the-same-text"; f("the-same-text"); f("the-same-text"); f("the-same-text");',
      'g("other-text-here"); g("other-text-here"); g("other-text-here"); g("other-text-here");',
      'h("short"); h("short"); h("short"); h("short");',
    ],
  ],
];

describe("the rules about the shape of the code", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect(await inLines(id, code)).toEqual(reported);
  });

  it("function-too-long counts the lines of code, without the comments", async () => {
    const long = ["function a() {", ...body(99), "}"];
    const short = ["function b() {", "  // one", ...body(98), "}"];

    expect(await inLines("function-too-long", [...long, ...short])).toEqual([1]);
  });

  it("nesting-too-deep obeys its parameter", async () => {
    const code = "function a() {\n  if (b) { for (;;) { if (c) { while (d) { e(); } } } }\n}";
    const params = { "typescript:nesting-too-deep": { max: 3 } };

    expect(await linesOf("nesting-too-deep", code)).toEqual([]);
    expect(await linesOf("nesting-too-deep", code, { params })).toEqual([1]);
  });
});
