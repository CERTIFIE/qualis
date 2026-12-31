// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ShareBar } from "../app/s/[solution]/components/SolutionTiles/components/ShareBar";
import { GateSummaryBadge } from "../components/projects/GateSummaryBadge";
import { LatestTile } from "../components/projects/ProjectsTiles/components/LatestTile";
import { RatingBadge } from "../components/shared/RatingBadge";
import type { GateSummary } from "../types/gate-summary";

const text = (node: ReactNode) => render(node).container.textContent;

afterEach(cleanup);

describe("a rating", () => {
  it("is read aloud with what it rates, also when there is none", () => {
    expect(text(<RatingBadge rating="B" label="Security" />)).toBe("BSecurity rating B");
    expect(text(<RatingBadge rating="B" />)).toBe("BRating B");
    expect(text(<RatingBadge rating={null} label="Security" />)).toBe("–Security: no rating");
    expect(text(<RatingBadge rating={undefined} />)).toBe("–No rating");
  });
});

describe("the gates of a solution", () => {
  const gate = (summary: Partial<GateSummary>): GateSummary => ({
    analysed: 0,
    passed: 0,
    failed: [],
    status: "none",
    ...summary,
  });

  it("are counted in words", () => {
    const failed = [{ key: "api", name: "API" }];

    expect(text(<GateSummaryBadge gate={gate({})} />)).toBe("No analysis");
    expect(text(<GateSummaryBadge gate={gate({ analysed: 3, passed: 2, failed, status: "failed" })} />)).toContain("1");
    expect(text(<GateSummaryBadge gate={gate({ analysed: 1, passed: 1, status: "passed" })} />)).toBe("Passed");
    expect(text(<GateSummaryBadge gate={gate({ analysed: 3, passed: 3, status: "passed" })} />)).toContain("3");
  });
});

describe("what has no data", () => {
  it("shows no bar of the lines of code, and a dash for the latest analysis", () => {
    expect(text(<ShareBar shares={[]} total={0} />)).toBe("");
    expect(text(<LatestTile project={undefined} />)).toContain("—");
  });

  it("names the largest project of a solution, with its part of the lines", () => {
    const shares = Array.from({ length: 8 }, (_, i) => ({ key: `p${i}`, name: `P${i}`, ncloc: i === 0 ? 30 : 10 }));

    expect(text(<ShareBar shares={shares} total={100} />)).toContain("P0");
    expect(text(<ShareBar shares={shares} total={100} />)).toContain("30%");
  });
});
