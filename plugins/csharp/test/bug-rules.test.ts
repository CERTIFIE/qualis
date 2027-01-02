import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import createPlugin from "../src/index.js";
import { inMethod, linesOf } from "./helpers.js";

/** A rule, the statements it reports and the statements themselves. */
const CASES: [id: string, reported: number[], statements: string[]][] = [
  [
    "identical-operands",
    [1, 2, 3, 4],
    [
      "x = a && b && a;",
      "x = a.B - a.B;",
      "x = a || (b || a);",
      "x = a ?? a;",
      "x = F() && F();",
      "x = 1 - 1;",
      "x = a && b;",
      "x = a + a;",
    ],
  ],
  [
    "duplicate-branches",
    [1, 3, 4, 5, 6],
    [
      "if (a) { F(); } else if (b) F(); else { F(); }",
      "if (a) { F(); } else if (b) { F(); } else { G(); }",
      "if (a) { F(); G(); } else if (b) { F(); G(); }",
      "switch (a) { case 1: F(); G(); break; case 2: { F(); G(); break; } default: H(); break; }",
      "switch (a) { case 1: F(); break; default: F(); break; }",
      "x = a ? b : (b);",
      "if (a) { F(); }",
      "if (a) { } else { }",
      "x = a ? b : c;",
    ],
  ],
  [
    "duplicate-condition",
    [1],
    [
      "if (a == 1) F(); else if (b) G(); else if ((a == 1)) H();",
      "if (a) F(); else if (b) G();",
      "if (a) F(); if (a) G();",
    ],
  ],
  [
    "single-pass-loop",
    [1, 2, 3, 4, 5],
    [
      "while (a) { F(); break; }",
      "for (;;) { return; }",
      "do { throw e; } while (a);",
      "foreach (var b in c) { F(b); return; }",
      "foreach (var b in c) { return; }",
      "while (a) { if (b) { continue; } break; }",
      "while (a) { if (b) { break; } }",
      "while (a) { }",
    ],
  ],
  [
    "wrong-loop-counter",
    [1, 2],
    [
      "for (var j = 0; j < n; i++) { F(); }",
      "for (var j = 0; (j < n); i += 1) { F(); }",
      "for (var j = 0; j < n; i++) { j++; }",
      "for (var j = 0; j < n; ++j) { F(); }",
      "for (var j = 0; More(); i++) { F(); }",
      "for (var j = 0; j < n; Next()) { F(); }",
      "for (;;) { F(); }",
    ],
  ],
  [
    "unread-collection",
    [1, 2, 3, 4],
    [
      "{ var a = new List<int>(); a.Add(1); }",
      "{ List<int> b = new(); b.Add(1); b.Clear(); }",
      "{ List<int> c = []; c.AddRange(x); }",
      "{ var d = new Dictionary<int, int>(); d[1] = 2; }",
      "{ var e = new List<int>(); e.Add(1); F(e); }",
      "{ var f = new HashSet<int>(); if (f.Add(1)) { F(); } }",
      "{ var g = new List<int>(source); g.Add(1); }",
      "{ var h = new Other(); h.Add(1); }",
      "{ int i = 1, j; i = 2; }",
      "{ var k = new List<int>(); F(o.k); }",
    ],
  ],
  [
    "whole-division",
    [1, 2, 3, 4, 5, 6],
    [
      "double a = 1 / 2;",
      "var b = (double)(1 / 2);",
      "double c; c = 3 / 2;",
      "var d = Math.Round(5 / 2);",
      "var e = 3 / 2 * 1.5;",
      "decimal f = 2 + 1 / 3;",
      "double g = 1.0 / 2;",
      "int h = 1 / 2;",
      "double i = unknown / 2;",
      "var j = Other(5 / 2);",
      "var k = (double)1 / 2;",
    ],
  ],
  [
    "float-equality",
    [1, 2],
    [
      "x = 0.1 + 0.2 == 0.3;",
      "x = b != (y * 2.5f);",
      "x = y == 0.5;",
      "x = 0.1m + 0.2m == 0.3m;",
      "x = 1 + 2 == 3;",
      "x = 0.1 + y < 3;",
      "x = y + z == 3;",
    ],
  ],
  [
    "forgotten-task",
    [1, 2],
    [
      "SaveAsync();",
      "Task.Run(() => F());",
      "_ = SaveAsync();",
      "var t = SaveAsync();",
      "Save();",
      "Func<Task> f = async () => { SaveAsync(); };",
    ],
  ],
  [
    "task-outlives-using",
    [1, 2],
    [
      "using (var a = Open()) { return a.ReadAsync(); }",
      "if (b) { using var c = Open(); if (d) { return Task.Run(() => c.Read()); } }",
      "{ using var e = Open(); return Task.FromResult(e.Read()); }",
      "{ using var g = Open(); return g; }",
      "return ReadAsync();",
      "{ using var h = Open(); Func<Task> i = async () => { return await h.ReadAsync(); }; }",
    ],
  ],
];

describe("the rules about mistakes in the logic", () => {
  it.each(CASES)("%s reports the statements it should", async (id, reported, statements) => {
    expect([...new Set(await inMethod(id, statements))]).toEqual(reported);
  });

  it("read the types of parameters and fields", async () => {
    const code = [
      "class A { private double share; private readonly int all = 3;",
      "  double Of(int done) => done / all;",
      "  void Set(int done) { share = done / all; }",
      "  bool Is(double x) { return x / all == share; }",
      "}",
    ].join("\n");

    expect(await linesOf("whole-division", code)).toEqual([2, 3]);
    expect(await linesOf("float-equality", code)).toEqual([4]);
  });

  it("report parameters replaced before they are read", async () => {
    const code = [
      "class A {",
      "  void F(int a) { G(); a = 1; H(a); }",
      "  void G(int a) { a = a + 1; }",
      "  void H(out int a) { a = 1; }",
      "  void I(int a) { if (b) { a = 1; } }",
      "  void J(int a) { a += 1; }",
      "  int K(int a) => 1;",
      "}",
    ].join("\n");

    expect(await linesOf("overwritten-parameter", code)).toEqual([2]);
  });

  it("report arguments in the wrong order", async () => {
    const code = [
      "class A { void Size(int width, int height, int depth) {} void Two(int ab, int cd) {} void Two(int cd) {}",
      "  void Compare(int left, int right) {} void Add(int a, int b) {}",
      "  void M() {",
      "    Size(box.Height, box.Width, 1);",
      "    Size(width, height, 1);",
      "    Size(height: height, width: width, depth: 1);",
      "    Two(cd, ab);",
      "    Compare(right, left);",
      "    Add(b, a);",
      "    Other(height, width);",
      "} }",
    ].join("\n");

    expect(await linesOf("swapped-arguments", code)).toEqual([4]);
  });
});

describe("a switch on an enum", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "qualis-enum-"));

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is checked when its labels are the values of one enum", async () => {
    const code = [
      "enum E { A, B } [Flags] enum F { A, B }",
      "class C { void M() {",
      "switch (e) { case E.A: X(); break; }",
      "switch (e) { case E.A: X(); break; default: Y(); break; }",
      "switch (e) { case E.A: case Names.E.B: X(); break; }",
      "switch (f) { case F.A: X(); break; }",
      "switch (n) { case 1: X(); break; }",
      "switch (n) { case E.A: X(); break; case 2: Y(); break; }",
      "switch (n) { }",
      "} }",
    ].join("\n");

    expect(await linesOf("incomplete-switch", code)).toEqual([3]);
  });

  it("knows the enums of the other files", async () => {
    const [type, use] = ["Type.cs", "Use.cs"].map((name) => path.join(dir, name)) as [string, string];
    const content = "class C { void M() { switch (e) { case Color.Red: X(); break; } } }";

    writeFileSync(type, "enum Color { Red, Green }");
    writeFileSync(use, content);

    const plugin = await createPlugin();
    const files = [type, use, path.join(dir, "Gone.cs")].map((absolutePath) => ({
      path: path.basename(absolutePath),
      absolutePath,
      language: "csharp",
    }));
    const log = { log: () => undefined };

    await plugin.prepare?.({ baseDir: dir, files, rules: [], options: {}, log });

    const rules = [{ id: "csharp:incomplete-switch", params: {} }];
    const { issues } = await plugin.analyzeFile({ file: files[1]!, content, rules });

    expect(issues.map((issue) => issue.message)).toEqual(["This switch does not handle Green of Color."]);
  });
});
