import { describe, expect, it } from "vitest";
import type { NewCodeMeasures, OverallMeasures } from "@qualis/schema";
import { checkConditions, evaluateGate, parseUnifiedDiff, resolveConfig, resolveRules, validate } from "../src/index.js";

describe("quality gate", () => {
  const overall = {
    ratings: { reliability: "A", security: "C", maintainability: "A" },
    issues: { total: 3, blocker: 0, critical: 0, major: 3, minor: 0, info: 0, bugs: 0, vulnerabilities: 3, securityHotspots: 0, codeSmells: 0 },
    technicalDebtMinutes: 0,
    debtRatio: 0,
    coverage: null,
    tests: null,
    duplication: { duplicatedLines: 0, duplicatedBlocks: 0, duplicatedFiles: 0, duplicatedLinesDensity: 4 },
  } as unknown as OverallMeasures;

  it("evaluates rating and numeric conditions and reports missing data", () => {
    const result = evaluateGate(
      {
        name: "g",
        conditions: [
          { metric: "securityRating", operator: "gt", threshold: "B" },
          { metric: "duplicatedLinesDensity", operator: "gt", threshold: 5 },
          { metric: "coverage", operator: "lt", threshold: 80 },
          { metric: "bugs", scope: "new", operator: "gt", threshold: 0 },
        ],
      },
      overall,
      null as NewCodeMeasures | null,
    );

    expect(result.status).toBe("failed");
    expect(result.conditions.map((c) => c.status)).toEqual(["failed", "passed", "no-data", "no-data"]);
  });

  it("rejects inconsistent conditions", () => {
    expect(() => checkConditions([{ metric: "coverage", operator: "lt", threshold: "A" }])).toThrow(/numeric/);
    expect(() => checkConditions([{ metric: "testFailures", scope: "new", operator: "gt", threshold: 0 }])).toThrow(/new code/);
  });
});

describe("git diff parsing", () => {
  it("collects added and changed lines of the new version", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -3,0 +4,2 @@",
      "+x",
      "+y",
      "@@ -10 +12 @@",
      "-old",
      "+new",
      "@@ -20,3 +23,0 @@",
      "diff --git a/gone.ts b/gone.ts",
      "--- a/gone.ts",
      "+++ /dev/null",
      "@@ -1,2 +0,0 @@",
    ].join("\n");
    const changed = parseUnifiedDiff(diff);

    expect(changed.get("src/a.ts")).toEqual([4, 5, 12]);
    expect(changed.has("gone.ts")).toBe(false);
  });
});

describe("configuration and rules", () => {
  it("validates configuration files against the schema", () => {
    expect(validate("config", { rules: { "typescript:no-eval": "off" } }).valid).toBe(true);
    const bad = validate("config", { rules: { "not a rule": "off" }, unknown: 1 });

    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it("applies defaults", () => {
    const config = resolveConfig("/tmp/My Project", {}, null);

    expect(config.project).toEqual({ key: "my-project", name: "My Project" });
    expect(config.duplication).toMatchObject({ minTokens: 100, minLines: 10 });
    expect(config.newCodeReference).toBe("auto");
  });

  it("resolves rule settings, parameters and warnings", () => {
    const manifest = {
      apiVersion: 1 as const,
      id: "x",
      name: "X",
      version: "1",
      languages: [{ id: "x", name: "X", extensions: [".x"] }],
      rules: [
        { id: "x:a", name: "A", languages: ["x"], type: "bug" as const, severity: "major" as const, tags: [], enabledByDefault: true, effortMinutes: 1, description: "d", rationale: "r", references: [], params: [{ name: "max", description: "", type: "integer" as const, default: 3 }] },
        { id: "x:b", name: "B", languages: ["x"], type: "bug" as const, severity: "minor" as const, tags: [], enabledByDefault: false, effortMinutes: 1, description: "d", rationale: "r", references: [] },
      ],
    };
    const { active, excludes, warnings } = resolveRules([manifest], {
      "x:a": { severity: "blocker", params: { max: 5, nope: 1 }, exclude: ["tests/**"] },
      "x:b": "critical",
      "x:zzz": "off",
    });

    expect(active.get("x:a")).toMatchObject({ severity: "blocker", defaultSeverity: "major", paramValues: { max: 5 } });
    expect(active.get("x:b")?.severity).toBe("critical");
    expect(excludes.get("x:a")).toEqual(["tests/**"]);
    expect(warnings).toEqual(['Rule x:a has no parameter "nope"; ignored', 'Unknown rule "x:zzz" in configuration']);
  });
});
