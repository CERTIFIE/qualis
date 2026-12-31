import { describe, expect, it } from "vitest";
import { RebuildCost } from "../src/evidence/rebuild-cost.js";
import { report } from "./report-kit.js";

function cost(statements: number, ncloc: number, dayRate = 500) {
  const r = report();

  Object.assign(r.measures.overall, { statements, ncloc });

  return RebuildCost.of(r, dayRate);
}

describe("RebuildCost", () => {
  it("computes COCOMO II.2000 with nominal factors", () => {
    // 2.94 × 100^1.0997, with 1.0997 = 0.91 + 0.01 × 18.97.
    expect(RebuildCost.EXPONENT).toBeCloseTo(1.0997, 10);
    expect(cost(100_000, 100_000)?.high.personMonths).toBeCloseTo(465.35, 0);
  });

  it("goes from the executable statements to the lines of code", () => {
    const range = cost(10_000, 37_000);

    expect(range?.low.size).toBe(10_000);
    expect(range?.high.size).toBe(37_000);
    expect(range?.low.cost).toBe((range?.low.days ?? 0) * 500);
    expect(cost(10_000, 37_000)).toEqual(range);
  });

  it("starts from the lines alone when no statement was counted, and has nothing to say without code", () => {
    const range = cost(0, 2000);

    expect(range?.low).toEqual(range?.high);
    expect(cost(0, 0)).toBeNull();
  });
});
