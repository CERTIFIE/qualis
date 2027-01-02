import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

/** The lines of the members of a class of tests that a rule reports, numbered from 1. */
const inClass = async (id: string, members: string[]) =>
  (await linesOf(id, `class T {\n${members.join("\n")}\n}`)).map((line) => line - 1);

describe("the rules for tests", () => {
  it("skipped-test reports the attributes that switch a test off", async () => {
    const members = [
      `[Fact(Skip = "later")] public void A() { Assert.True(x); }`,
      `[Test, Ignore("later")] public void B() { Assert.That(x); }`,
      `[Ignore] class C { }`,
      `[Fact(Skip = null)] public void D() { Assert.True(x); }`,
      `[Test, Ignore("x", Until = "2030-01-01")] public void E() { Assert.That(x); }`,
      `[Column(Skip = "a")] public void F() { }`,
    ];

    expect(await inClass("skipped-test", members)).toEqual([1, 2, 3]);
  });

  it("test-without-check follows the methods of the file", async () => {
    const members = [
      "[Fact] public void A() { Run(); }",
      "[TestMethod] public async Task B() => await Run();",
      "[TestCase(1)] public void C(int a) { Loop(); }",
      "[Theory] public void D(int a) { Same(a); }",
      "void Same(int a) { Inner(a); } void Inner(int a) { Assert.Equal(1, a); } void Loop() { Loop(); } void Run() { }",
      "[Fact] public void E() { mock.Verify(m => m.Go()); }",
      "[Fact] public void F() { x.Should().Be(1); }",
      "[TestCase(1, ExpectedResult = 2)] public int G(int a) { return Add(a); }",
      "[TestMethod, ExpectedException(typeof(E))] public void H() { Run(); }",
      "[Fact] public void DoesNotThrow() { Run(); }",
      "public void I() { Run(); }",
      `[Fact(Skip = "x")] public void J() { Run(); }`,
      "[Fact] public void K() { if (x) throw new E(); }",
    ];

    expect(await inClass("test-without-check", members)).toEqual([1, 2, 3]);
  });

  it("unfinished-check reports Should alone", async () => {
    const members = ["void A() {", "x.Should();", "x.Should().Be(1);", "var s = x.Should();", "x.Should(1); }"];

    expect(await inClass("unfinished-check", members)).toEqual([2]);
  });
});
