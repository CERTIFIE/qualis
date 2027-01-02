import { describe, expect, it } from "vitest";
import { analyzeSnippet, inLines, linesOf } from "./helpers.js";

describe("comparisons", () => {
  it("knows NaN by its two names", async () => {
    const lines = await inLines("no-compare-nan", [
      "a === NaN;",
      "(Number.NaN) != a;",
      "a === Other.NaN;",
      "a === b.Number.NaN;",
      "a < NaN;",
      "a === Number.MAX_VALUE;",
    ]);

    expect(lines).toEqual([1, 2]);
  });

  it("checks typeof on both sides", async () => {
    const lines = await inLines("valid-typeof", [
      'typeof a === "strnig";',
      '"strnig" !== (typeof a);',
      'typeof a === "string";',
      "typeof a === typeof b;",
      'a === "strnig";',
      'typeof a + "strnig";',
    ]);

    expect(lines).toEqual([1, 2]);
  });

  it("compares names and members only", async () => {
    const lines = await inLines("no-self-compare", [
      "a === a;",
      "this.a.b <= (this.a.b);",
      "a() === a();",
      "a().b === a().b;",
      "a === b;",
      "a + a;",
    ]);

    expect(lines).toEqual([1, 2]);
  });

  it("asks for strict equality except with null", async () => {
    const lines = await inLines("strict-equality", ["a == b;", "a != b;", "a == null;", "null != a;", "a === b;"]);

    expect(lines).toEqual([1, 2]);
  });

  it("reports assignments used as conditions", async () => {
    const lines = await inLines("no-cond-assign", [
      "if (a = b) {}",
      "while (a = b) {}",
      "do {} while (a = b);",
      "for (; (a = b); ) {}",
      "for (; a = b; ) {}",
      "a = b ? c : d;",
      "(a = b) ? c : d;",
      "for (;;) {}",
      "if (a === b) {}",
    ]);

    expect(lines).toEqual([1, 2, 3, 5]);
  });
});

describe("control flow", () => {
  it("follows the jumps out of a finally block", async () => {
    const inFinally = (code: string) => `L: for (;;) { try {} finally { ${code} } }`;
    const lines = await inLines("no-unsafe-finally", [
      inFinally("break;"),
      inFinally("continue L;"),
      inFinally("throw a;"),
      inFinally("switch (a) { default: continue; }"),
      inFinally("while (a) { break L; }"),
      inFinally("while (a) { break; }"),
      inFinally("switch (a) { default: break; }"),
      inFinally("M: for (;;) { for (;;) { continue M; } }"),
      inFinally("function f() { return 1; }"),
      inFinally("class A { m() { return 1; } }"),
      "for (;;) { try { break; } catch { continue; } finally { a(); } }",
    ]);

    expect(lines).toEqual([1, 2, 3, 4, 5]);
  });

  it("knows the statements that always jump", async () => {
    const inCase = (code: string) => `switch (a) { case 1: ${code} default: b(); }`;
    const lines = await inLines("no-fallthrough", [
      inCase("{ return; }"),
      inCase("try { return; } catch { throw a; }"),
      inCase("try { return; } finally { b(); }"),
      inCase("try { b(); } finally { return; }"),
      inCase("for (;;) { continue; }"),
      inCase("{ }"),
      inCase("try { return; } catch { b(); }"),
      inCase("try { b(); } catch { return; }"),
      inCase("if (b) { return; }"),
      inCase("if (b) { return; } else { b(); }"),
      inCase(""),
      inCase("b(); /* fall through */"),
      inCase("b(); /* other */"),
    ]);

    expect(lines).toEqual([5, 6, 7, 8, 9, 10, 13]);
  });

  it("reports the first statement after a jump", async () => {
    const lines = await inLines("no-unreachable", [
      "function a() { return 1; b(); c(); }",
      "switch (a) { case 1: break; b(); }",
      "switch (a) { default: break; b(); }",
      "namespace N { throw a; b(); }",
      "function b() { return c(); function c() {} interface I {} type T = 1; ; }",
      "function c() { return 1; class A {} }",
      "function d() { b(); c(); return 1; }",
    ]);

    expect(lines).toEqual([1, 2, 3, 4, 6]);
  });

  it("compares case labels without their spaces and parentheses", async () => {
    const lines = await inLines("no-duplicate-case", [
      "switch (a) { case b.c: break; case (b . c): break; default: }",
      "switch (a) { case 1: break; case 2: break; default: }",
    ]);

    expect(lines).toEqual([1]);
  });

  it("accepts empty catch blocks with a comment", async () => {
    const lines = await inLines("no-empty-catch", [
      "try {} catch {}",
      "try {} catch { /* the file is optional */ }",
      "try {} catch /* outside */ {}",
      "try {} catch { a(); }",
    ]);

    expect(lines).toEqual([1, 3]);
  });
});

describe("object literals", () => {
  it("compares the names known without running the code", async () => {
    const lines = await inLines("no-dupe-keys", [
      'x = { a: 1, "a": 2 };',
      "x = { 1: 1, [1]: 2 };",
      "x = { a, a() {} };",
      "x = { get a() { return 1; }, get a() { return 2; } };",
      "x = { get a() { return 1; }, set a(v) {}, a: 1 };",
      "x = { a: 1, get a() { return 1; } };",
      "x = { get a() { return 1; }, set a(v) {} };",
      "x = { set a(v) {}, get a() { return 1; } };",
      "x = { a: 1, ...b, a: 2 };",
      "x = { [a]: 1, [a]: 2 };",
      "x = { [`a`]: 1, [`a`]: 2 };",
    ]);

    expect(lines).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("promises", () => {
  it("reports the ones nobody waits for", async () => {
    const lines = await linesOf(
      "no-floating-promises",
      [
        "declare function load(): Promise<void>;",
        "declare function maybe(): Promise<void> | undefined;",
        "declare function thenable(): { then: number };",
        "declare let kept: unknown;",
        "load();",
        "maybe();",
        "new Promise(() => undefined);",
        "(load)();",
        "load().then(() => undefined);",
        "load().then(() => undefined, () => undefined);",
        "load().catch(() => undefined);",
        "void load();",
        "await load();",
        "kept = load();",
        "kept;",
        "thenable();",
        "`${load()}`;",
        "export {};",
      ].join("\n"),
    );

    expect(lines).toEqual([5, 6, 7, 8, 9]);
  });

  it("knows the test definitions of node:test however they are imported", async () => {
    const lines = await linesOf(
      "no-floating-promises",
      [
        "declare function require(name: string): any;",
        'import * as all from "node:test";',
        'const { test: named, mock, ...rest } = require("node:test") as never;',
        'const { it, test: renamed } = require("node:test");',
        "declare module 'node:test' { export function test(): Promise<void>; export function run(): Promise<void>; }",
        "all.test();",
        "all.run();",
        "export {};",
      ].join("\n"),
      { nodeTypes: true },
    );

    expect(lines).toEqual([7]);
  });
});

describe("size and comments", () => {
  it("reports long parameter lists where the function starts when it has no name", async () => {
    const parameters = "a, b, c, d, e, f, g, h";
    const lines = await inLines("too-many-parameters", [
      `const x = (${parameters}) => 1;`,
      `function y(${parameters}) {}`,
      `function z(this: Window, a, b, c, d, e, f, g) {}`,
    ]);

    expect(lines).toEqual([1, 2]);
  });

  it("places an issue on the file when it is too long", async () => {
    const { issues } = await analyzeSnippet("\nconst a = 1;\nconst b = 2;\n", {
      typeCheck: false,
      params: { "typescript:file-too-long": { max: 1 } },
    });

    expect(issues.find((i) => i.ruleId === "typescript:file-too-long")?.range).toEqual({
      startLine: 1,
      startColumn: 1,
      endLine: 1,
      endColumn: 2,
    });
  });

  it("measures functions without a name", async () => {
    const code = "export default () => (a ? (b ? 1 : 2) : 3);";
    const params = { "typescript:cognitive-complexity": { max: 1 }, "typescript:function-complexity": { max: 1 } };

    expect(await linesOf("cognitive-complexity", code, { params, typeCheck: false })).toEqual([1]);
    expect(await linesOf("function-complexity", code, { params, typeCheck: false })).toEqual([1]);
  });

  it("recognises code in comments", async () => {
    const lines = await inLines("commented-out-code", [
      "/* const a = 1; */",
      "/** const a = 1; */",
      "// await load();",
      "a();",
      "// a.b;",
      "a();",
      "// if (a) {",
      "//   b();",
      "// }",
      "a();",
      "// a = b; the value",
      "a(); // return the value of a;",
      "// eslint-disable-next-line { a: 1 }",
      "a();",
      "// see a.b => c",
      "a();",
      "// first;",
      "a();",
      "/* */",
      "/* a */ /* let b; */",
    ]);

    expect(lines).toEqual([1, 3, 5, 7, 20]);
  });
});

describe("deprecated APIs", () => {
  it("looks at the overload that is called", async () => {
    const lines = await linesOf(
      "deprecated-api",
      [
        "declare function plain(a: string): void;",
        "/** @deprecated */",
        "declare function plain(a: number): void;",
        "declare const api: {",
        "  /** @deprecated Use read. */",
        "  load(): void;",
        "  read(): void;",
        "};",
        "/** @deprecated */",
        "declare class Old {}",
        "declare namespace Lib {",
        "  /** @deprecated */",
        "  const value: number;",
        "}",
        'plain("a");',
        "plain(1);",
        "api.load();",
        "api.read();",
        "new Old();",
        "Lib.value;",
        "const { load } = api;",
        "unknownName;",
        "new api.Missing();",
        "export { Old as Older };",
      ].join("\n"),
    );

    expect(lines).toEqual([16, 17, 19, 20]);
  });

  it("reports an API given another name once, where it is named, and then the uses of the new name", async () => {
    const code = [
      "declare namespace Lib {",
      "  /** @deprecated */",
      "  function old(): void;",
      "}",
      "import a = Lib.old;",
      "a();",
    ];
    const { issues } = await analyzeSnippet(code.join("\n"));
    const found = issues.filter((i) => i.ruleId === "typescript:deprecated-api");

    expect(found.map((i) => [i.range.startLine, i.message])).toEqual([
      [5, '"old" is deprecated.'],
      [6, '"a" is deprecated.'],
    ]);
  });
});
