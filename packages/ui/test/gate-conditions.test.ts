import type { QualityGateConditionResult } from "@qualis/schema";
import { describe, expect, it } from "vitest";
import { GateCauses } from "../components/hero/HeroOverview/lib/gate-causes.ts";
import { GateConditionText } from "../components/overview/GateCondition/lib/gate-condition-text.ts";
import { file, issue, report, rule } from "./kit/demo-report.ts";
import { english } from "./kit/i18n.tsx";

const words = new GateConditionText(english);
const condition = (more: Partial<QualityGateConditionResult>): QualityGateConditionResult => ({
  metric: "coverage",
  scope: "overall",
  operator: "lt",
  threshold: 80,
  actual: null,
  status: "no-data",
  ...more,
});

describe("a condition of the quality gate in words", () => {
  it("says its limit in the unit of the metric", () => {
    expect(words.threshold(condition({}))).toBe("fails below 80.0%");

    expect(words.threshold(condition({ metric: "bugs", operator: "gt", threshold: 0 }))).toBe("fails above 0");

    expect(words.threshold(condition({ metric: "securityRating", threshold: "A" }))).toBe("worse than A");
  });

  it("says why it was not evaluated, also for reports that do not say it", () => {
    expect(words.noData(condition({ actual: 81 }))).toBeNull();
    expect(words.noData(condition({}))).toBe("no coverage report");
    expect(words.noData(condition({ scope: "new" }))).toBe("no new code in this analysis");
    expect(words.noData(condition({ metric: "testFailures" }))).toBe("no test reports");
    expect(words.noData(condition({ metric: "debtRatio" }))).toBe("no data");
    expect(words.noData(condition({ reason: "no report" }))).toBe("no report");

    expect(words.noData(condition({ reason: "no report", onNoData: "warn" }))).toBe("not evaluated: no report");
  });
});

describe("what to fix for a condition to pass", () => {
  const smell = rule("typescript:max-params", "code-smell", "minor");
  const uncovered = (path: string, uncoveredLines: number[], more: Parameters<typeof file>[2] = {}) =>
    file(path, 20, { coverage: { coveredLines: [], uncoveredLines, partialLines: [] }, ...more });
  const analysed = report({
    key: "shop",
    name: "Shop",
    finishedAt: "2026-11-30T10:00:00.000Z",
    files: [
      uncovered("b.ts", [4]),
      uncovered("a.ts", [7], { newLines: [7] }),
      uncovered("c.ts", [9, 2], { newLines: [2] }),
      file("d.ts", 20),
    ],
    rules: [smell],
    issues: [issue(smell, "a.ts", 1), issue(smell, "a.ts", 2, { isNew: true })],
  });

  it("is the files with most lines not run, then by their path", () => {
    expect(GateCauses.of(analysed, condition({})).files).toEqual([
      { path: "c.ts", lines: [2, 9] },
      { path: "a.ts", lines: [7] },
      { path: "b.ts", lines: [4] },
    ]);
  });

  it("is only the new code when the condition is about it", () => {
    expect(GateCauses.of(analysed, condition({ scope: "new" })).files).toEqual([
      { path: "a.ts", lines: [7] },
      { path: "c.ts", lines: [2] },
    ]);

    const { issues } = GateCauses.of(analysed, condition({ metric: "issues", scope: "new" }));

    expect(issues.map(({ range }) => range.startLine)).toEqual([2]);
  });
});
