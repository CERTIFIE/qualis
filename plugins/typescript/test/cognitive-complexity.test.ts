import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

const RULE = "typescript:cognitive-complexity";

/** The cognitive complexity the rule reports for the only function of a snippet (max 0 reports every function). */
async function scoreOf(code: string): Promise<number | null> {
  const analysis = await analyzeSnippet(code, { params: { [RULE]: { max: 0 } }, typeCheck: false });
  const message = analysis.issues.find((i) => i.ruleId === RULE)?.message ?? "";
  const match = / is (\d+) \(max/.exec(message);

  return match ? Number(match[1]) : null;
}

describe("cognitive complexity", () => {
  it.each([
    ["one if", "function f(a) { if (a) { return 1; } return 0; }", 1],
    ["else if and else add one each, without nesting", "function f(a, b) { if (a) {} else if (b) {} else {} }", 3],
    [
      "nesting adds the depth to each nested structure",
      "function f(a, b) { if (a) { for (const x of b) { if (x) {} } } }",
      6,
    ],
    ["a switch counts once, whatever its cases", "function f(x) { switch (x) { case 1: case 2: break; default: } }", 1],
    ["a ternary nested in an if", "function f(a, b) { if (a) { return b ? 1 : 2; } return 0; }", 3],
    ["catch counts, and nests what it holds", "function f(a) { try { g(); } catch (e) { if (a) {} } }", 3],
    ["each run of one logical operator counts once", "function f(a, b, c) { return a && b && c; }", 1],
    ["a change of logical operator starts a new run", "function f(a, b, c) { if (a && b || c) {} }", 3],
    [
      "?? costs nothing: it is a default value, not a branch to follow",
      "function f(a, b, c) { return a ?? b ?? c; }",
      null,
    ],
    ["a jump to a label counts", "function f() { outer: for (;;) { break outer; } }", 2],
    ["a plain break does not", "function f() { for (;;) { break; } }", 1],
    ["recursion counts", "function f(n) { return n > 0 ? f(n - 1) : 0; }", 2],
    ["a nested function nests its content", "function f(a) { a.forEach((x) => { if (x) {} }); }", 2],
    ["while and do loops count like for", "function f(a) { while (a) {} do {} while (a); }", 2],
  ] as const)("%s", async (_name, code, expected) => {
    expect(await scoreOf(code)).toBe(expected);
  });

  it("reports nothing below the maximum, which is 15 by default", async () => {
    const analysis = await analyzeSnippet("function f(a) { if (a) { return 1; } return 0; }", { typeCheck: false });

    expect(analysis.issues.filter((i) => i.ruleId === RULE)).toEqual([]);
  });
});
