import { describe, expect, it } from "vitest";
import { Maintainability, type FunctionMetrics } from "../src/index.js";

const fn = (name: string, [startLine, endLine]: [number, number], maxNestingDepth = 0) => ({
  metrics: {
    name,
    kind: "function",
    range: { startLine, endLine, startColumn: 1, endColumn: 1 },
    ncloc: endLine - startLine + 1,
    parameters: 0,
    complexity: 1,
    cognitiveComplexity: 0,
    maxNestingDepth,
  } as FunctionMetrics,
});

const namesOf = (found: { fn: ReturnType<typeof fn> }[]) => found.map((f) => f.fn.metrics.name);

describe("Maintainability", () => {
  it("finds the long functions, and not the ones around them", () => {
    const functions = [fn("outer", [1, 50]), fn("inner", [5, 40]), fn("long", [60, 90]), fn("short", [91, 110])];

    expect(namesOf(Maintainability.longFunctions(functions, 20))).toEqual(["inner", "long"]);
  });

  it("finds the functions with many levels", () => {
    const functions = [fn("flat", [1, 2], 4), fn("deep", [3, 4], 5)];

    expect(namesOf(Maintainability.deepFunctions(functions, 4))).toEqual(["deep"]);
  });

  it("finds the functions that copy an earlier one", () => {
    const functions = [fn("a", [1, 5]), fn("b", [6, 10]), fn("a", [11, 15]), fn("a", [16, 17])];
    const found = Maintainability.sameFunctions(functions, ({ metrics }) => metrics.name);

    expect(found.map((f) => f.message)).toEqual(['This has the same code as "a", at line 1.']);
  });

  it("finds the texts written many times", () => {
    const texts = ["abcd", "abcd", "ab", "ab", "ab", "wxyz"].map((key, place) => ({ key, place }));

    expect(Maintainability.repeatedTexts(texts, { max: 1, length: 3 })).toEqual([
      { place: 0, message: "This text is written 2 times in the file; give it a name." },
    ]);
  });
});
