import { describe, expect, it } from "vitest";
import { RegexRisk } from "../src/index.js";

/** Whether the time of a failed match doubles with a longer text, measured on expressions of a few characters. */
describe("RegexRisk", () => {
  it.each([
    String.raw`^(a+)+$`,
    String.raw`^(a*)*b`,
    String.raw`^(\w+\s?)*$`,
    String.raw`^([a-z]+)*\.$`,
    String.raw`^(\d|\w)+$`,
    String.raw`(x+x+)+y`,
    String.raw`^(?:(?<name>[\w.]+)-?)+@`,
    String.raw`^((a+)+)$`,
    String.raw`^(\w+\d)+$`,
    String.raw`^([^"]+|")*$`.replace('|"', "|,"),
    String.raw`^(a{2,})+$`,
  ])("finds %s", (source) => {
    expect(RegexRisk.find(source)).toBe(source);
  });

  it.each([
    String.raw`^a+$`,
    String.raw`^(a+b)+$`,
    String.raw`^(\w+\.)+com$`,
    String.raw`(a+)+`,
    String.raw`^(a|b)+$`,
    String.raw`^(.|\n)*$`,
    String.raw`^(?>a+)+$`,
    String.raw`^(a++)+$`,
    String.raw`^(a+){2}$`,
    String.raw`^([a-z]+[-_])*$`,
    String.raw`^(\d{1,3}\.){3}\d{1,3}$`,
    String.raw`^(?=a+)+$`,
    String.raw`^\p{L}+\u0041\bx$`,
    String.raw`^[\]a-]+\t$`,
    "(a",
    "a)",
    "[a",
    "",
  ])("accepts %s", (source) => {
    expect(RegexRisk.find(source)).toBeUndefined();
  });
});
