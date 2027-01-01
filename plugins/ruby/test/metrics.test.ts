import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

const ruby = (...lines: string[]) => lines.join("\n");

/** The measures of the first function of a snippet. */
const functionOf = async (code: string) => (await analyzeSnippet(code)).functions?.[0];

describe("size", () => {
  it("counts lines, code and comments", async () => {
    const code = ruby(
      "# frozen_string_literal: true",
      "",
      "# ------",
      "a = 1 # the first",
      "=begin",
      "notes",
      "",
      "=end",
      "text = <<~EOS",
      "  one",
      "",
      "  two",
      "EOS",
      "__END__",
      "data",
      "",
    );
    const { measures, codeLines } = await analyzeSnippet(code);

    expect(measures).toMatchObject({ lines: 15, ncloc: 5, commentLines: 3, statements: 2 });
    expect(codeLines).toEqual([4, 9, 10, 12, 13]);
  });

  it("reads \\r\\n and an empty file", async () => {
    expect((await analyzeSnippet("a = 1\r\n\r\n# b\r\n")).measures).toMatchObject({
      lines: 3,
      ncloc: 1,
      commentLines: 1,
    });

    expect((await analyzeSnippet("")).measures).toMatchObject({ lines: 0, ncloc: 0, statements: 0 });
  });

  it("counts classes and statements, not modules and definitions", async () => {
    const code = ruby(
      "module Shop",
      "  class Order",
      "    attr_reader :lines",
      "    def total",
      "      sum = 0",
      "      if lines",
      "        lines.each { |l| sum += l }",
      "      end",
      "      sum",
      "    end",
      "  end",
      "  Point = Struct.new(:x)",
      "end",
    );
    const { measures } = await analyzeSnippet(code);

    expect(measures).toMatchObject({ classes: 1, functions: 1, statements: 7 });
  });
});

describe("functions", () => {
  it("have the names and the kinds a developer looks for", async () => {
    const code = ruby(
      "def top; end",
      "class Order",
      "  def initialize(a, b = 1, *c, d:, e: 2, **f, &g); end",
      "  def total = 1",
      "  def self.find(id); end",
      "  class << self",
      "    def all; end",
      "  end",
      "  def outer",
      "    def inner; end",
      "    [->(x, y) { x }, lambda { |x| x }, proc do |x| x end]",
      "    lines.each { |l| l }",
      "  end",
      "end",
    );
    const { functions } = await analyzeSnippet(code);

    expect(functions?.map((f) => [f.name, f.kind, f.parameters])).toEqual([
      ["top", "function", 0],
      ["Order#initialize", "constructor", 7],
      ["Order#total", "method", 0],
      ["Order.find", "method", 1],
      ["Order.all", "method", 0],
      ["Order#outer", "method", 0],
      ["Order#inner", "local-function", 0],
      ["<lambda>", "lambda", 2],
      ["<lambda>", "lambda", 1],
      ["<lambda>", "lambda", 1],
    ]);
  });
});

describe("cyclomatic complexity", () => {
  it.each([
    ["conditions", "if a then 1 elsif b then 2 else 3 end", 3],
    ["unless and modifiers", "unless a; end; b if c; d unless e", 4],
    ["loops", "while a do end; until a do end; for x in y do end; b while c; d until e", 6],
    ["operators", "a && b || c and d or e; f ||= 1; g &&= 2; h += 1", 7],
    ["each value of a when", "case a when 1, 2 then b when 3 then c else d end", 4],
    [
      "patterns, not the one that takes everything",
      "case a\nin Integer | Float then b\nin [x] if x > 1 then c\nin _ then d\nend",
      5,
    ],
    ["rescue", "begin; a; rescue B; c; rescue D; e; end; f rescue g", 4],
    ["a ternary and safe navigation", "a ? b : c&.d", 2],
    ["not those of a lambda inside", "-> { a if b }", 1],
    ["those of a block", "x.each { |y| a if y }", 2],
  ])("counts %s", async (_, body, expected) => {
    expect((await functionOf(`def m\n${body}\nend`))?.complexity).toBe(expected);
  });

  it("adds the code out of the methods to the file", async () => {
    const { measures } = await analyzeSnippet("def m\n  a if b\nend\nc if d\n-> { e if f }\n");

    expect(measures.complexity).toBe(5);
  });
});

describe("cognitive complexity", () => {
  it.each([
    ["elsif and else cost 1 without nesting", "if a then 1 elsif b then 2 else 3 end", 3],
    ["nesting adds the depth", "if a\nwhile b\nc if d\nend\nend", 6],
    ["the condition is not nested", "if (a ? b : c)\nend", 2],
    ["a case counts once", "case a when 1 then b when 2 then c else d end", 1],
    ["a case nests", "case a when 1 then b if c end", 3],
    ["patterns count once", "case a\nin 1 then b\nin 2 then c\nend", 1],
    ["rescue counts and nests", "begin\na\nrescue B\nc if d\nelse\ne\nend", 3],
    ["the same operator counts once", "a && b && (c and d)", 1],
    ["a change of operator counts again", "a && b || c", 2],
    ["a negated group is a run of its own", "a && !(b && c)", 2],
    ["a block nests", "x.each do |y|\na if y\nend", 2],
    ["a lambda nests, and only once", "-> { a if b }", 2],
    ["recursion", "m(1) + self.m(2) + other.m(3) + n(4)", 2],
    ["more statements in parentheses", "(a; b) && c", 1],
    ["safe navigation is free", "a&.b", 0],
  ])("%s", async (_, body, expected) => {
    expect((await functionOf(`def m(z)\n${body}\nend`))?.cognitiveComplexity).toBe(expected);
  });

  it("gives the numbers of the reference examples", async () => {
    const sumOfPrimes = ruby(
      "def sum_of_primes(max)",
      "  total = 0",
      "  for i in 2..max do",
      "    for j in 2...i do",
      "      if i % j == 0",
      "        total -= i",
      "      end",
      "    end",
      "    total += i",
      "  end",
      "  total",
      "end",
    );

    // 7 in the paper, with the labelled continue that Ruby does not have.
    expect((await functionOf(sumOfPrimes))?.cognitiveComplexity).toBe(6);
  });

  it("counts a function inside another once in the file", async () => {
    const { measures } = await analyzeSnippet("def m\n  -> { a if b }\nend\nc if d\n");

    expect(measures.cognitiveComplexity).toBe(3);
  });
});

describe("nesting", () => {
  it.each([
    ["a", 0],
    ["if a\nelsif b\nend", 1],
    ["if a\nwhile b\nbegin\nc\nend\nend\nend", 3],
    ["-> { a if b }", 0],
  ])("%j", async (body, expected) => {
    expect((await functionOf(`def m\n${body}\nend`))?.maxNestingDepth).toBe(expected);
  });
});

describe("tokens", () => {
  it("counts operators and operands, a pair of brackets and a plain text once", async () => {
    const { halstead } = await analyzeSnippet('def m(a)\n  a + "b c"\nend\n');

    // def ( + and m a a "b c"
    expect(halstead).toEqual({ distinctOperators: 3, distinctOperands: 3, totalOperators: 3, totalOperands: 4 });
  });

  it("leaves comments and the require lines out of the duplications", async () => {
    const { cpdTokens } = await analyzeSnippet('require "json"\nrequire_relative "a"\n# note\nputs "a#{b}"\n');

    expect(cpdTokens?.map((t) => t.image)).toEqual(["puts", '"', "a", "#{", "b", "}", '"']);
    expect(new Set(cpdTokens?.map((t) => t.startLine))).toEqual(new Set([4]));
  });
});

describe("executable lines", () => {
  it("are those of Ruby's Coverage", async () => {
    // What `ruby -rcoverage -e 'Coverage.line_stub(file)'` marks.
    const code = ruby(
      "class A", // 1
      "  attr_reader :x,", // 2
      "              :y",
      "  def go(a)", // 4
      "    if a", // 5
      "      1",
      "    elsif b(1)", // 7
      "      'two'",
      "    else",
      "      nil",
      "    end",
      "    begin",
      "      bar", // 13
      "    rescue Foo => e",
      '      "baz #{e}"', // 15
      "    ensure",
      "      qux", // 17
      "    end",
      "    while a", // 19
      "      b", // 20
      "    end",
      "  end",
      "  # note",
      "  def f = 1", // 24
      "end",
    );

    expect((await analyzeSnippet(code)).executableLines).toEqual([1, 2, 4, 5, 7, 13, 15, 17, 19, 20, 24]);
  });
});

describe("positions and errors", () => {
  it("counts the columns in UTF-16 units", async () => {
    const { issues } = await analyzeSnippet('a = "é😀"; eval(b)\n');

    expect(issues.find((i) => i.ruleId === "ruby:no-eval")?.range).toEqual({
      startLine: 1,
      startColumn: 12,
      endLine: 1,
      endColumn: 19,
    });
  });

  it("still measures a file with a syntax error, with a warning", async () => {
    const { measures, diagnostics } = await analyzeSnippet("a = 1\ndef m(\n  b = ]\n");

    expect(measures.ncloc).toBe(3);

    expect(diagnostics).toEqual([
      { level: "warning", message: expect.stringMatching(/^Syntax error near line \d; results/) as string },
    ]);
  });
});
