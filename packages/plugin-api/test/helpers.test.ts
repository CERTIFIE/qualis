import { describe, expect, it } from "vitest";
import { HalsteadCounter, Suppressions, withoutCommentStars } from "../src/index.js";

describe("withoutCommentStars", () => {
  it("removes the star that starts each line of a block comment", () => {
    expect(withoutCommentStars("*\n * Sums the values.\n   *   @param a first\n plain line\n")).toBe(
      "\n Sums the values.\n   @param a first\n plain line\n",
    );
  });

  it("is linear on long runs of spaces", () => {
    const started = Date.now();

    withoutCommentStars(" ".repeat(200_000));
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("Suppressions", () => {
  it("reads the rule ids of a directive, separated by commas or spaces, before the reason", () => {
    const s = Suppressions.parse([
      { startLine: 1, endLine: 1, text: " qualis-ignore-next-line a:x, b:y c:z -- not d:w" },
      { startLine: 5, endLine: 5, text: " qualis-ignore-line" },
    ]);

    expect(s.isSuppressed("a:x", 2)).toBe(true);
    expect(s.isSuppressed("c:z", 2)).toBe(true);
    expect(s.isSuppressed("d:w", 2)).toBe(false);
    expect(s.isSuppressed("any:rule", 5)).toBe(true);
  });
});

describe("HalsteadCounter", () => {
  it("counts distinct and total operators and operands", () => {
    const counter = new HalsteadCounter();

    for (const image of ["=", "+", "="]) {
      counter.operator(image);
    }

    for (const image of ["a", "b", "a", "1"]) {
      counter.operand(image);
    }

    expect(counter.counts()).toEqual({
      distinctOperators: 2,
      distinctOperands: 3,
      totalOperators: 3,
      totalOperands: 4,
    });
  });
});
