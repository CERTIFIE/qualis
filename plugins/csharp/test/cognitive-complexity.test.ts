import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

const RULE = "csharp:cognitive-complexity";

/** The cognitive complexity the rule reports for the only method of a snippet (max 0 reports every method). */
async function scoreOf(body: string): Promise<number | null> {
  const analysis = await analyzeSnippet(`class A { void M(int a, int b, int[] xs) { ${body} } }`, {
    params: { [RULE]: { max: 0 } },
  });
  const message = analysis.issues.find((i) => i.ruleId === RULE)?.message ?? "";
  const match = / is (\d+) \(max/.exec(message);

  return match ? Number(match[1]) : null;
}

describe("cognitive complexity of C# methods", () => {
  it.each([
    ["one if", "if (a > 0) { return; }", 1],
    ["else if and else add one each, without nesting", "if (a > 0) { } else if (b > 0) { } else { }", 3],
    ["nesting adds the depth", "if (a > 0) { foreach (var x in xs) { if (x > 0) { } } }", 6],
    ["a switch counts once", "switch (a) { case 1: case 2: break; default: break; }", 1],
    ["catch counts and nests", "try { M(a, b, xs); } catch (System.Exception) { if (a > 0) { } }", 4],
    ["a change of logical operator starts a new run", "if (a > 0 && b > 0 || a < b) { }", 3],
  ] as const)("%s", async (_name, body, expected) => {
    expect(await scoreOf(body)).toBe(expected);
  });

  it("reports nothing below the maximum, which is 15 by default", async () => {
    const analysis = await analyzeSnippet("class A { void M(int a) { if (a > 0) { return; } } }");

    expect(analysis.issues.filter((i) => i.ruleId === RULE)).toEqual([]);
  });
});
