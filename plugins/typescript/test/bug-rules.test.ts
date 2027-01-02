import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "identical-operands",
    [1, 2, 3, 4],
    [
      "a && b && a;",
      "a.b - a.b;",
      "a || (b || a);",
      "(x() === 1) || (x() === 1);",
      "next() && next();",
      "1 - 1;",
      "a && b;",
      "a + a;",
    ],
  ],
  [
    "boundary-comparison",
    [1, 2, 3, 4, 5],
    [
      "a.indexOf(b) > 0;",
      "0 < a.search(b);",
      "a.length >= 0;",
      "0 > a.size;",
      "0 <= a.length;",
      "a.indexOf(b) >= 0;",
      "a.length > 0;",
      "0 === a.length;",
      "a.count >= 0;",
      "a.length > b;",
    ],
  ],
  ["float-equality", [1, 2], ["a + 0.1 === b;", "0.3 != (a / b);", "a === 0.5;", "a + 1 === b;", "a + 0.1 < b;"]],
  [
    "duplicate-branches",
    [1, 3, 4, 5, 6],
    [
      "if (a) { f(); } else if (b) { f(); } else { f(); }",
      "if (a) { f(); } else if (b) { f(); } else { g(); }",
      "if (a) { f(); g(); } else if (b) { f(); g(); }",
      "switch (a) { case 1: f(); g(); break; case 2: { f(); g(); break; } default: h(); }",
      "switch (a) { case 1: f(); break; default: f(); }",
      "a ? f() : f();",
      "switch (a) { case 1: case 2: f(); break; case 3: break; }",
      "if (a) { f(); }",
      "if (a) {} else {}",
      "a ? f() : g();",
    ],
  ],
  [
    "wrong-loop-counter",
    [1, 2],
    [
      "for (let j = 0; j < n; i++) { f(); }",
      "for (let j = 0; (j < n); i += 1) { f(); }",
      "for (let j = 0; j < n; i++) { j++; }",
      "for (let j = 0; j < n; j++) { f(); }",
      "for (let j = 0; more(); i++) { f(); }",
      "for (let j = 0; a.b < 3; i++) { f(); }",
      "for (let j = 0; j < n; next()) { f(); }",
      "for (;;) { f(); }",
    ],
  ],
  ["ignored-result", [1], ["a.trim();", "a.replace(b);", "b = a.trim();", "trim();"]],
  [
    "unstopped-timer",
    [1, 2, 3],
    [
      "function a() { setInterval(f, 1); }",
      "function b() { const lost = setInterval(f, 1); }",
      "function c() { this.gone = window.setInterval(f, 1); }",
      "function d() { const kept = setInterval(f, 1); return () => clearInterval(kept); }",
      "function e() { return setInterval(f, 1); }",
      "setInterval(f, 1);",
      "function g() { setInterval(f, 1).unref(); }",
      "function h() { setTimeout(f, 1); }",
    ],
  ],
  [
    "overwritten-parameter",
    [1],
    [
      "function f(a) { g(); a = 1; return a; }",
      "function g(a) { a = a || 1; return a; }",
      "function h(a) { if (a) { a = 1; } return a; }",
      "function i(a) { a = 1; return arguments[0] + a; }",
      "function j({ a }) { a = 1; return a; }",
      "const k = (a) => a;",
    ],
  ],
  [
    "swapped-arguments",
    [3, 4],
    [
      "function size(width, height, depth) {}",
      "const area = (width, height) => 0;",
      "size(box.height, box.width, 1);",
      "area(height, width);",
      "size(width, depth, height2);",
      "area(width, height);",
      "other(height, width);",
      "function compare(left, right) {}",
      "compare(right, left);",
    ],
  ],
  [
    "unread-collection",
    [1, 3],
    [
      "function a() { const list = []; list.push(1); list[0] = 2; }",
      "function b() { const list = []; list.push(1); return list; }",
      "const seen = new Set(); seen.add(1);",
      "const known = new Map(); if (known.delete(1)) { f(); }",
      "export const all = []; all.push(1);",
      "const rows = []; rows.push(1); f({ rows });",
      "const none = []; f(o.none);",
      "const some = new Thing(); some.add(1);",
      "const size = []; size.push(1); f(size.length);",
    ],
  ],
];

describe("the rules about mistakes in the logic", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await inLines(id, code))]).toEqual(reported);
  });

  it("know what is a string and what is an array from the types", async () => {
    const code = [
      "declare const text: string, list: number[] | undefined, router: { replace(a: string): void };",
      "text.replace('a', 'b');",
      "list?.concat([1]);",
      "router.replace('a');",
      "const other = text.slice(1);",
      "text.length;",
      "declare const n: number, x: any;",
      "n.toFixed(2); x.slice(1);",
    ];

    expect(await linesOf("ignored-result", code.join("\n"))).toEqual([2, 3]);
  });

  it("read the parameters of an imported or declared function", async () => {
    const code = [
      "class Box { resize(width: number, height: number) {} }",
      "export const fit = (b: Box, width: number, height: number) => b.resize(height, width);",
    ];

    expect(await linesOf("swapped-arguments", code.join("\n"))).toEqual([2]);
  });
});
