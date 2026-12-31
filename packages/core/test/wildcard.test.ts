import { describe, expect, it } from "vitest";
import { Wildcard } from "../src/wildcard.js";

const matchesWildcard = Wildcard.matches.bind(Wildcard);

describe("matchesWildcard", () => {
  it.each([
    ["external:eslint:react-hooks/*", "external:eslint:react-hooks/rules-of-hooks", true],
    ["external:eslint:react-hooks/*", "external:eslint:no-eval", false],
    ["*:no-eval", "external:eslint:no-eval", true],
    ["external:*:no-*", "external:ruff:no-print", true],
    ["a*b*c", "abc", true],
    ["a*b*c", "acb", false],
    ["ab*ba", "aba", false],
    ["exact", "exact", true],
    ["exact", "exactly", false],
    ["*", "", true],
    ["a.b+c", "a.b+c", true],
    ["a.b", "axb", false],
  ])("%s matches %s: %s", (pattern, text, expected) => {
    expect(matchesWildcard(pattern, text)).toBe(expected);
  });

  it("is linear on a pattern that makes a regular expression backtrack", () => {
    const pattern = `${"a*".repeat(50)}b`;
    const text = "a".repeat(100_000);
    const started = Date.now();

    expect(matchesWildcard(pattern, text)).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
