import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

describe("no-floating-promises and node:test", () => {
  it("accepts top-level test definitions but not unawaited subtests", async () => {
    const code = `import { describe, test } from "node:test";
declare module "node:test" {
  export function test(name: string, fn: (t: { test(name: string, fn: () => void): Promise<void> }) => unknown): Promise<void>;
  export function describe(name: string, fn: () => void): Promise<void>;
  export namespace test { function skip(name: string, fn: () => void): Promise<void>; }
}
describe("suite", () => {});
test.skip("later", () => {});
test("top", async (t) => {
  t.test("sub", () => {});
});
`;
    const result = await analyzeSnippet(code);
    const lines = result.issues.filter((i) => i.ruleId === "typescript:no-floating-promises").map((i) => i.range.startLine);

    expect(lines).toEqual([10]);
  });
});

describe("no-floating-promises and promise chains", () => {
  it("treats catch().finally() as handled and then().finally() as not handled", async () => {
    const code = `declare function main(): Promise<void>;
main().catch(() => undefined).finally(() => undefined);
main().then(() => undefined).finally(() => undefined);
`;
    const result = await analyzeSnippet(code);

    expect(result.issues.filter((i) => i.ruleId === "typescript:no-floating-promises").map((i) => i.range.startLine)).toEqual([3]);
  });
});
