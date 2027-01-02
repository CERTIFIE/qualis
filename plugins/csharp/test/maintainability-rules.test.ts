import { describe, expect, it } from "vitest";
import { analyzeSnippet, inMethod, linesOf } from "./helpers.js";

/** The lines of the members of a class that a rule reports, numbered from 1. */
const inClass = async (id: string, members: string[], declaration = "class T") =>
  (await linesOf(id, `${declaration} {\n${members.join("\n")}\n}`)).map((line) => line - 1);

describe("the rules about the shape of the code", () => {
  it("nested-conditional reports the inner one, also in parentheses", async () => {
    const statements = ["x = a ? 1 : b ? 2 : 3;", "x = a ? (b ? 1 : 2) : 3;", "x = a ? F(b ? 1 : 2) : 3;"];

    expect(await inMethod("nested-conditional", statements)).toEqual([1, 2]);
  });

  it("duplicate-function compares the methods of one class", async () => {
    const copy = (name: string) => [`int ${name}(int a) {`, "  F(a);", "  G(a);", "  H(a);", "}"];
    const code = ["class A {", ...copy("X"), ...copy("Y"), "}", "class B {", ...copy("X"), "}"];

    expect(await linesOf("duplicate-function", code.join("\n"))).toEqual([7]);
  });

  it("mergeable-if leaves comments and else alone", async () => {
    const statements = [
      "if (a) { if (b) F(); }",
      "if (a) if (b) F();",
      "if (a) { /* new */ if (b) F(); }",
      "if (a) { if (b) F(); else G(); }",
      "if (a) { if (b) F(); } else G();",
      "if (a) { if (b) F(); G(); }",
    ];

    expect(await inMethod("mergeable-if", statements)).toEqual([1, 2]);
  });

  it("boolean-branches leaves a list of checks alone", async () => {
    const statements = [
      "bool A() { if (a) return false; return true; }",
      "x = a ? true : false;",
      "bool B() { if (a) return true; if (b) return true; return false; }",
      "bool C() { if (a) return 1; else if (b) return true; else return false; }",
      "x = a ? true : b;",
    ];

    expect(await inMethod("boolean-branches", statements)).toEqual([1, 2]);
  });

  it("repeated-text ignores the attributes", async () => {
    const members = [
      `[A("text-one-here")] [B("text-one-here")] [C("text-one-here")] [D("text-one-here")] int a;`,
      `void A() { F("text-two-here"); F("text-two-here"); F("text-two-here"); F("text-two-here"); }`,
    ];

    expect(await inClass("repeated-text", members)).toEqual([2]);
  });

  it("magic-number accepts the numbers that have a name", async () => {
    const members = [
      "int a = 60; static readonly int[] B = { 30, 40 }; int C { get; set; } = 50;",
      "int D => 60;",
      "void E(int f = 70) { const int g = 80; x = y[3]; z = 1 + 2 + 0L + 1.0m; }",
      "void H() { x = 0xFF; }",
      "void I() { var j = 1_000; }",
      "[K(100)] void L() { M(-5); }",
    ];

    expect(await inClass("magic-number", members)).toEqual([2, 4, 5, 6]);
  });

  it("function-too-long and nesting-too-deep obey their parameter", async () => {
    const code = "class T { void A() {\n if (a) {\n  if (b) {\n   F();\n  }\n }\n} }";
    const params = { "csharp:nesting-too-deep": { max: 1 }, "csharp:function-too-long": { max: 6 } };
    const { issues } = await analyzeSnippet(code, { params });
    const ids = issues.map((issue) => issue.ruleId);

    expect(ids).toContain("csharp:nesting-too-deep");
    expect(ids).toContain("csharp:function-too-long");
  });
});

describe("the rules about code that nothing uses", () => {
  it("unused-private-method knows who can call a method", async () => {
    const members = [
      "private void A() { A(); }",
      "void B() { }",
      "private void C() { } public void D() { C(); list.ForEach(K); } void K() { }",
      "[Hook] private void E() { } void OnEnable() { } static void Main() { }",
      "void IThing.F() { } protected void G() { } public void H() { }",
      "class Inner { void I() { } public void J() { } }",
    ];

    expect(await inClass("unused-private-method", members)).toEqual([1, 2, 6]);
    expect(await inClass("unused-private-method", members.slice(0, 2), "partial class T")).toEqual([]);
  });

  it("unused-parameter reports the methods whose calls are all known", async () => {
    const members = [
      "private int A(int a, int b) { return a; }",
      "public int B(int a) => A(1, 2);",
      "private int C(int c) => 1; void D() { F(C); this.A(1, 2); }",
      "void E() { int G(int g) { return 1; } G(1); }",
      "private int H(int _h) { return 1; }",
      "private int I(int i) => throw new NotImplementedException();",
    ];

    expect(await inClass("unused-parameter", members)).toEqual([1, 4]);
  });

  it("empty-method accepts a comment", async () => {
    const members = [
      "public void A() { }",
      "public void B() { /* nothing */ }",
      "public virtual void C() { } protected override void D() { } [Hook] void E() { }",
      "public void F() { void G() { } }",
      "abstract void H(); T() { } Action i = () => { };",
    ];

    expect(await inClass("empty-method", members)).toEqual([1, 4]);
  });

  it("console-output reports only the output", async () => {
    const statements = [
      `Console.WriteLine("a");`,
      `System.Console.Out.Write("b");`,
      "Console.ReadLine();",
      "a.Write(1);",
    ];

    expect(await inMethod("console-output", statements)).toEqual([1, 2]);
  });
});
