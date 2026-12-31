import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

const functionsOf = async (code: string) => (await analyzeSnippet(code)).functions ?? [];

describe("the functions of a C# file", () => {
  it("are named after their type and member", async () => {
    const functions = await functionsOf(`
class A {
  A() { }
  ~A() { }
  int P { get { return 1; } set { } }
  int Q => 1;
  int this[int i] { get { return i; } }
  event Action E { add { } remove { } }
  public static A operator +(A a, A b) { return a; }
  public static implicit operator int(A a) { return 1; }
  void M() {
    int Local(int x) { return x; }
    Run(x => x, () => 1, (a, b) => a);
  }
  abstract void None();
}
interface I { void D() { } }
void Top() { }
`);

    expect(functions.map((f) => [f.name, f.kind, f.parameters])).toEqual([
      ["A.A", "constructor", 0],
      ["A.~A", "constructor", 0],
      ["A.P.get", "accessor", 0],
      ["A.P.set", "accessor", 0],
      ["A.Q.get", "accessor", 0],
      ["A.this[].get", "accessor", 0],
      ["A.E.add", "accessor", 0],
      ["A.E.remove", "accessor", 0],
      ["A.operator +", "method", 2],
      ["A.operator int", "method", 1],
      ["A.M", "method", 0],
      ["Local", "local-function", 1],
      ["<lambda>", "lambda", 1],
      ["<lambda>", "lambda", 0],
      ["<lambda>", "lambda", 2],
      ["I.D", "method", 0],
      ["Top", "local-function", 0],
    ]);
  });

  it("have a cyclomatic complexity that counts every kind of decision", async () => {
    const [m] = await functionsOf(`
class A {
  int M(int a, string s, object o) {
    for (;;) { }
    foreach (var x in s) { }
    while (a > 0) { }
    do { } while (a > 0);
    s ??= "x";
    s = s ?? (a > 0 ? "y" : "z");
    a = a + 1;
    return o switch { int => 1, string => 2, _ => 0 };
  }
}`);

    // 1 + for, foreach, while, do, ??=, ??, ?:, two arms.
    expect(m?.complexity).toBe(10);
  });

  it("have a cognitive complexity that follows nesting, jumps, patterns and recursion", async () => {
    const functions = await functionsOf(`
class A {
  void Loops(int a) { for (;;) { while (a > 0) { do { } while (a > 1); } } }
  void Goto() { goto end; end: ; }
  int Recursive(int a) { return Recursive(a) + this.Recursive(a) + other.Recursive(a) + Run(a); }
  bool Patterns(object o) => o is (int or long) and not (> 0 and < 3) or null;
  void Lambda() { Run(() => { if (true) { } }); }
  bool Logic(bool a, bool b) => a && (a || b) && !(a && b);
  int Switch(int a) => a switch { 1 => a > 0 ? 1 : 2, _ => 0 };
}
if (true) { Run(() => { if (true) { } }); }
`);

    expect(functions.map((f) => [f.name, f.cognitiveComplexity])).toEqual([
      ["A.Loops", 6],
      ["A.Goto", 1],
      ["A.Recursive", 2],
      ["A.Patterns", 4],
      ["A.Lambda", 2],
      ["<lambda>", 1],
      ["A.Logic", 4],
      ["A.Switch", 3],
      ["<lambda>", 1],
    ]);
  });

  it("include the anonymous methods, whose decisions are not those of the method around them", async () => {
    const functions = await functionsOf(`
class A {
  void M(int a) {
    if (a > 0) { }
    Run(delegate (int x, string y) { if (x > 0) { while (x > 1) { } } });
    Run(delegate { });
  }
}`);

    expect(
      functions.map((f) => [f.name, f.kind, f.parameters, f.complexity, f.cognitiveComplexity, f.maxNestingDepth]),
    ).toEqual([
      ["A.M", "method", 1, 2, 6, 1],
      ["<lambda>", "lambda", 2, 3, 3, 2],
      ["<lambda>", "lambda", 0, 1, 0, 0],
    ]);
  });

  it("have a nesting depth that skips else-if and inner functions", async () => {
    const [m] = await functionsOf(`
class A { void M(int a) {
  if (a > 0) { } else if (a > 1) { try { } finally { } }
  Run(() => { if (a > 0) { if (a > 1) { if (a > 2) { } } } });
} }`);

    expect(m?.maxNestingDepth).toBe(2);
  });
});

describe("a C# file", () => {
  it("counts the complexity of the code outside functions", async () => {
    const { measures } = await analyzeSnippet("if (a) { }\nrecord R(int X);\nstruct S { }\nclass C { }\n");

    expect(measures).toMatchObject({ complexity: 1, cognitiveComplexity: 1, classes: 3, functions: 0, statements: 1 });
  });

  it("with syntax errors is analysed with a warning that names the line", async () => {
    const { diagnostics, functions } = await analyzeSnippet("class A {\n  void M() { }\n  int = ;\n}\n");

    expect(diagnostics).toEqual([
      { level: "warning", message: "Syntax error near line 3; results for this file may be incomplete." },
    ]);

    expect(functions?.map((f) => f.name)).toEqual(["A.M"]);
  });

  it("has the executable lines of compound statements, initializers and accessors", async () => {
    const { executableLines } = await analyzeSnippet(
      [
        `class A {`,
        `  int P { get; } =`,
        `    1;`,
        `  int F;`,
        `  // a comment`,
        `  void M() {`,
        `    int a =`,
        `      1;`,
        `    using (x) {`,
        `      ;`,
        `    }`,
        `    void Local() { }`,
        `  }`,
        `}`,
      ].join("\n"),
    );

    expect(executableLines).toEqual([3, 6, 7, 8, 9, 12, 13]);
  });

  it("has comment lines without the empty ones, and blocks of several lines of code", async () => {
    const { measures } = await analyzeSnippet('/*\n * text\n *\n */\nvar a = @"x\n\ny";\n');

    expect(measures).toMatchObject({ commentLines: 1, ncloc: 2 });
  });
});
