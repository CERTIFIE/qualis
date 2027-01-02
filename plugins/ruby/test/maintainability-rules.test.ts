import { describe, expect, it } from "vitest";
import { analyzeSnippet, linesOf } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  ["nested-conditional", [1, 2], ["a ? 1 : b ? 2 : 3", "a ? (b ? 1 : 2) : 3", "a ? f(b ? 1 : 2) : 3"]],
  [
    "duplicate-function",
    [7],
    [
      "class A",
      "  def a(x)",
      "    f x",
      "    g x",
      "    h x",
      "  end",
      "  def b(x)",
      "    f x",
      "    g x",
      "    h x",
      "  end",
      "end",
      "class B",
      "  def a(x)",
      "    f x",
      "    g x",
      "    h x",
      "  end",
      "end",
    ],
  ],
  [
    "mergeable-if",
    [2],
    [
      "if a",
      "  if b then f end",
      "end",
      "if a",
      "  # only the new ones",
      "  if b then f end",
      "end",
      "if a then if b then f else g end end",
      "if a then if b then f end else g end",
      "if a then if b then f end; g end",
      "if (user = find) then if user.b then f end end",
    ],
  ],
  [
    "boolean-branches",
    [1, 2, 3],
    [
      "if a then true else false end",
      "b = a ? false : true",
      "unless a then return true else return false end",
      "if a then true elsif b then false else c end",
      "if a then true else true end; if a then true end; b = a ? true : nil",
    ],
  ],
  [
    "repeated-text",
    [2],
    [
      'require "the/same/text"; require "the/same/text"; require "the/same/text"; require "the/same/text"',
      'f("other text"); f("other text"); f("other text"); f("other text")',
      'f("short"); f("short"); f("short"); f("short"); f("a #{b} long"); f("a #{b} long")',
    ],
  ],
  [
    "magic-number",
    [2, 3, 4],
    [
      "A = { b: [30, 40] }.freeze",
      "x = 60",
      "sleep(3.5)",
      "C.each { |c| c + 70 }",
      "def f(a = 50, b: 60) = a[3] + 5.minutes + 1 + 0.0",
      "f(wait: 90)",
    ],
  ],
  ["global-variable", [1, 2], ["$a = 1", "$b ||= 2", "$stdout = io; x = $a"]],
  ["class-variable", [1, 2], ["class A; @@a = 1; end", "class B; def b; @@a += 1; end; end", "@a = @@a"]],
  [
    "method-missing-alone",
    [1],
    [
      "class A; def method_missing(name); end; end",
      "class B; def method_missing(name); end; private def respond_to_missing?(name, all); end; end",
      "class C; def missing; end; end",
    ],
  ],
];

describe("the rules about the shape of the code", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await linesOf(id, code.join("\n")))]).toEqual(reported);
  });

  it("function-too-long and nesting-too-deep obey their parameter", async () => {
    const code = "def a\n  if b\n    while c\n      d\n    end\n  end\nend";
    const params = { "ruby:nesting-too-deep": { max: 1 }, "ruby:function-too-long": { max: 6 } };
    const { issues } = await analyzeSnippet(code, { params });
    const ids = issues.map((issue) => issue.ruleId);

    expect(ids).toContain("ruby:nesting-too-deep");
    expect(ids).toContain("ruby:function-too-long");
  });
});
