import { describe, expect, it } from "vitest";
import { CodeTree } from "../lib/code-tree";
import { IssueFacets } from "../lib/issue-facets";
import type { IssueFilters } from "../types/issue-filters";
import { IssueOrder } from "../lib/issue-order";
import { RatingBands } from "../lib/rating-bands";
import { ReportFacts } from "../lib/report-facts";
import { TrendDelta } from "../components/overview/lib/trend-delta";
import { file, issue, rule } from "./kit/demo-report.ts";

const bug = rule("typescript:no-empty", "bug", "minor");
const smell = rule("typescript:max-params", "code-smell", "critical", { effortMinutes: 60 });
const ISSUES = [
  issue(smell, "src/b/two.ts", 9, { isNew: true }),
  issue(bug, "src/a/one.ts", 5),
  issue(bug, "src/a/one.ts", 2),
  issue(bug, "index.ts", 1),
];
const ALL: IssueFilters = { type: [], severity: [], rule: [], dir: [], file: [], onlyNew: false, text: "" };
const lines = (filters: Partial<IssueFilters>) =>
  ISSUES.filter((i) => IssueFacets.matches(i, { ...ALL, ...filters })).map((i) => i.range.startLine);

describe("issues", () => {
  it("match every filter that is set", () => {
    expect(lines({})).toEqual([9, 5, 2, 1]);
    expect(lines({ onlyNew: true })).toEqual([9]);
    expect(lines({ type: ["bug"], dir: ["src/a"] })).toEqual([5, 2]);
    expect(lines({ severity: ["critical"], file: ["index.ts"] })).toEqual([]);
    expect(lines({ rule: ["typescript:no-empty", "typescript:max-params"] })).toEqual([9, 5, 2, 1]);
  });

  it("are searched in message, rule and path, whatever the case", () => {
    expect(lines({ text: "VALUE9" })).toEqual([9]);
    expect(lines({ text: "No-Empty" })).toEqual([5, 2, 1]);
    expect(lines({ text: "SRC/" })).toEqual([9, 5, 2]);
    expect(lines({ text: "nothing" })).toEqual([]);
  });

  it("are counted by facet among those the other filters leave", () => {
    const filters = { ...ALL, type: ["bug"], dir: ["src/a"] };

    expect([...IssueFacets.counts(ISSUES, filters, "type")]).toEqual([["bug", 2]]);

    expect([...IssueFacets.counts(ISSUES, filters, "dir")]).toEqual([
      ["src/a", 2],
      ["(root)", 1],
    ]);
  });

  it("are sorted by file and line, by severity or by effort", () => {
    const order = (sort: "file" | "severity" | "effort") => IssueOrder.sort(ISSUES, sort).map((i) => i.range.startLine);

    expect(order("file")).toEqual([1, 2, 5, 9]);
    expect(order("severity")).toEqual([9, 1, 2, 5]);
    expect(order("effort")).toEqual([9, 1, 2, 5]);
  });

  it("have a worst severity for each type", () => {
    expect(ReportFacts.worstSeverity(ISSUES, "code-smell")).toBe("critical");
    expect(ReportFacts.worstSeverity(ISSUES, "vulnerability")).toBeNull();
  });

  it("belong to the first two folders of their path", () => {
    expect(["a/b/c/d.ts", "a/b.ts", "b.ts"].map(IssueFacets.directory)).toEqual(["a/b", "a", "(root)"]);
  });
});

describe("files", () => {
  const covered = { coveredLines: [1, 2, 3], uncoveredLines: [4], partialLines: [] };
  const FILES = [
    file("src/deep/only/a.ts", 10, { coverage: covered }),
    file("src/deep/only/b.ts", 10, { coverage: { ...covered, coveredLines: [], notInReports: true } }),
    file("main.ts", 5),
  ];

  it("have a line coverage only when lines can be covered", () => {
    expect(FILES.map(ReportFacts.lineCoverage)).toEqual([75, 0, null]);

    expect(
      ReportFacts.lineCoverage(file("e.ts", 1, { coverage: { ...covered, coveredLines: [], uncoveredLines: [] } })),
    ).toBeNull();
  });

  it("add up, with the coverage weighted by lines", () => {
    const sum = CodeTree.aggregate(FILES);

    expect(sum).toMatchObject({
      files: 3,
      ncloc: 20,
      covered: 3,
      coverable: 5,
      notInReports: 1,
      minMaintainability: null,
    });

    expect(CodeTree.coverage(sum)).toBe(60);
    expect(CodeTree.coverage(CodeTree.aggregate([]))).toBeNull();
  });

  it("are listed by folder, folders with a single folder inside as one row", () => {
    expect(CodeTree.rows(FILES, "").map((r) => [r.name, r.path, r.dir, r.agg.files])).toEqual([
      ["src/deep/only", "src/deep/only", true, 2],
      ["main.ts", "main.ts", false, 1],
    ]);

    expect(CodeTree.rows(FILES, "src/deep/only").map((r) => [r.name, r.file?.path])).toEqual([
      ["a.ts", "src/deep/only/a.ts"],
      ["b.ts", "src/deep/only/b.ts"],
    ]);
  });
});

describe("numbers", () => {
  it("place a debt ratio on bands of the same width", () => {
    expect([0, 5, 7.5, 20, 50, 100, 500].map((ratio) => RatingBands.debtBandPosition(ratio))).toEqual([
      0, 20, 30, 60, 80, 100, 100,
    ]);
  });

  it("say how they changed, and whether that is good", () => {
    const label = (now: number, before: number | undefined, lower: boolean) =>
      TrendDelta.between(now, before, lower, String);

    expect(label(3, undefined, true)).toBeNull();
    expect(label(3, 3, true)).toEqual({ text: "±0", tone: "flat" });
    expect(label(5, 3, true)).toEqual({ text: "▲ 2", tone: "bad" });
    expect(label(5, 3, false)).toEqual({ text: "▲ 2", tone: "good" });
    expect(label(1, 3, true)).toEqual({ text: "▼ 2", tone: "good" });
  });
});
