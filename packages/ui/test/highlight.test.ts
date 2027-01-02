import { describe, expect, it } from "vitest";
import { LineMarks } from "../lib/line-marks";
import { Tokenizer } from "../lib/tokenizer";

const kindsIn = (language: string, lines: string[]) =>
  Tokenizer.tokenize(lines, language).map((line) => line.filter((s) => s.kind).map((s) => `${s.kind}:${s.text}`));
const kinds = (...lines: string[]) => kindsIn("typescript", lines);

describe("tokenize", () => {
  it("tells keywords, types, calls, numbers, strings and comments apart", () => {
    expect(kinds('const n: Item = make(12_000, "a\\"b", \'c\'); // end')).toEqual([
      ["k:const", "t:Item", "f:make", "n:12_000", 's:"a\\"b"', "s:'c'", "c:// end"],
    ]);
  });

  it("follows a comment and a template string over more lines", () => {
    expect(kinds("a /* one", "two", "three */ return `x", "\\` y` + 1")).toEqual([
      ["c:/*", "c: one"],
      ["c:two"],
      ["c:three */", "k:return", "s:`", "s:x"],
      ["s:\\` y`", "n:1"],
    ]);
  });

  it("keeps the text as it is, also when a string is not closed", () => {
    const lines = ["let a = 'open", "x / y / z", "", '  <T,>(é: "π") => `${a}`;'];

    expect(Tokenizer.tokenize(lines).map((line) => line.map((s) => s.text).join(""))).toEqual(lines);
  });
});

describe("tokenize Ruby", () => {
  it("knows its keywords, comments and quotes", () => {
    const lines = ["def total(a) = make(a) # the 1st", "`ls`; x // 2", "=begin", "if", "=end", "unless User"];

    expect(kindsIn("ruby", lines)).toEqual([
      ["k:def", "f:total", "f:make", "c:# the 1st"],
      ["s:`ls`", "n:2"],
      ["c:=begin"],
      ["c:if"],
      ["c:=end"],
      ["k:unless", "t:User"],
    ]);
  });

  it("colours only the tags of a template", () => {
    const lines = [`<p class="if"><%= link_to("a") -%> don't`, "<%# if %>", "<% if a", "return %> return"];

    expect(kindsIn("erb", lines)).toEqual([
      ["k:<%=", "f:link_to", 's:"a"', "k:-%>"],
      ["k:<%", "c:# if ", "k:%>"],
      ["k:<%", "k:if"],
      ["k:return", "k:%>"],
    ]);

    expect(Tokenizer.tokenize(lines, "erb").map((line) => line.map((s) => s.text).join(""))).toEqual(lines);
  });

  it("colours the expressions of a Razor page", () => {
    const lines = [`@if (ok) { <p class="if">@Model.Name don't</p> }`, "@* a @b *@ a@b.example @@c"];

    expect(kindsIn("razor", lines)).toEqual([["k:@if", "k:@Model.Name"], ["c:@* a @b *@"]]);
    expect(Tokenizer.tokenize(lines, "razor").map((line) => line.map((s) => s.text).join(""))).toEqual(lines);
  });
});

describe("markRanges", () => {
  const [line = []] = Tokenizer.tokenize(["let total = 1;"]);

  it("cuts the pieces where a mark starts and ends", () => {
    const pieces = LineMarks.split(line, [{ start: 6, end: 13, cls: "bug" }]);

    expect(pieces.map((p) => p.text).join("")).toBe("let total = 1;");

    expect(
      pieces
        .filter((p) => p.mark === "bug")
        .map((p) => p.text)
        .join(""),
    ).toBe("tal = 1");
  });

  it("changes nothing without marks, and gives the first of two marks on the same text", () => {
    expect(LineMarks.split(line, [])).toBe(line);
    const both = [
      { start: 0, end: 3, cls: "one" },
      { start: 0, end: 9, cls: "two" },
    ];

    expect(LineMarks.split(line, both).map((p) => p.mark)).toEqual([
      "one",
      "two",
      "two",
      undefined,
      undefined,
      undefined,
    ]);
  });
});
