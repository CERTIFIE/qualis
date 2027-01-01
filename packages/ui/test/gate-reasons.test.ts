import type { QualityGateConditionResult } from "@qualis/schema";
import { describe, expect, it } from "vitest";
import { GateReasons } from "../lib/gate-reasons.ts";
import { english } from "./kit/i18n.tsx";

const failed = (more: Partial<QualityGateConditionResult>): QualityGateConditionResult => ({
  metric: "coverage",
  scope: "overall",
  operator: "lt",
  threshold: 80,
  actual: null,
  status: "failed",
  ...more,
});
const reasons = new GateReasons(english);
const lineOf = (...conditions: QualityGateConditionResult[]) => reasons.line(GateReasons.of({ conditions }));
const newIssues = (actual: number) => failed({ metric: "issues", scope: "new", operator: "gt", threshold: 0, actual });

describe("why a quality gate fails", () => {
  it("is nothing for the conditions that pass or were not asked to have data", () => {
    expect(
      GateReasons.of({ conditions: [failed({ status: "passed", actual: 90 }), failed({ status: "no-data" })] }),
    ).toEqual([]);
  });

  it("says once what is missing", () => {
    expect(lineOf(failed({}), failed({ scope: "new" }), failed({ metric: "branchCoverage" }))).toBe("No coverage data");
    expect(lineOf(failed({ metric: "testFailures" }))).toBe("No test data");
    expect(lineOf(failed({}), failed({ metric: "testSuccessDensity" }))).toBe("No coverage or test data");
    expect(lineOf(failed({ metric: "debtRatio" }))).toBe("No debt ratio data");
  });

  it("does not stop on a reason without anything missing", () => {
    expect(() => reasons.line([{ missing: [], condition: null }])).not.toThrow();
  });

  it("counts, with the limit when it is not zero", () => {
    expect(lineOf(newIssues(1))).toBe("1 new issue");
    expect(lineOf(newIssues(1200))).toBe("1,200 new issues");
    expect(lineOf(failed({ metric: "bugs", threshold: 5, actual: 7 }))).toBe("7 bugs (limit 5)");
    expect(lineOf(failed({ metric: "vulnerabilities", threshold: 0, actual: 1 }))).toBe("1 vulnerability");
    expect(lineOf(failed({ metric: "failedFiles", threshold: 0, actual: 2 }))).toBe("2 files not analysed");
  });

  it("says the value and the limit of the other metrics", () => {
    expect(lineOf(failed({ actual: 72 }))).toBe("Coverage 72.0% (limit 80.0%)");
    expect(lineOf(failed({ actual: 72, scope: "new" }))).toBe("Coverage of new code 72.0% (limit 80.0%)");

    expect(lineOf(failed({ metric: "technicalDebtMinutes", operator: "gt", threshold: 60, actual: 90 }))).toBe(
      "Technical debt 1h 30min (limit 1h)",
    );

    expect(lineOf(failed({ metric: "securityRating", operator: "gt", threshold: "A", actual: "C" }))).toBe(
      "Security rating C (limit A)",
    );
  });

  it("puts what is missing first, and counts the reasons after the third", () => {
    const reasons = [
      failed({ actual: 70 }),
      newIssues(2),
      failed({ metric: "testFailures" }),
      failed({ metric: "bugs", threshold: 0, actual: 1 }),
    ];

    expect(lineOf(...reasons)).toBe("No test data · Coverage 70.0% (limit 80.0%) · 2 new issues · 1 more");
  });

  it("can be told also when the report names no condition", () => {
    expect(reasons.sentence("Quality gate fails", [])).toBe("Quality gate fails");

    expect(reasons.sentence("Quality gate fails", GateReasons.of({ conditions: [newIssues(1)] }))).toBe(
      "Quality gate fails: 1 new issue",
    );
  });
});

describe("why the projects of a solution fail", () => {
  const project = (...conditions: QualityGateConditionResult[]) => GateReasons.of({ conditions });

  it("is the reason itself for one project", () => {
    expect(reasons.across([project(newIssues(4))])).toBe("4 new issues");
  });

  it("counts the projects of each reason, the most common first", () => {
    const duplicated = failed({ metric: "duplicatedLinesDensity", operator: "gt", threshold: 3, actual: 9 });

    expect(
      reasons.across([
        project(newIssues(4), duplicated),
        project(newIssues(1), failed({ actual: 1 })),
        project(failed({ actual: 2 }), newIssues(9)),
      ]),
    ).toBe("New issues (all) · Coverage below the limit (2) · Duplicated lines above the limit (1)");
  });

  it("stays one line for many projects without data", () => {
    const projects = Array.from({ length: 10 }, () => project(failed({}), failed({ metric: "testFailures" })));

    expect(reasons.across(projects)).toBe("No coverage or test data (all)");
  });

  it("puts a rating under its limit", () => {
    const rating = project(failed({ metric: "securityRating", operator: "gt", threshold: "A", actual: "C" }));

    expect(reasons.across([rating, rating])).toBe("Security rating below the limit (all)");
  });
});
