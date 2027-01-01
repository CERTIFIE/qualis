import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NewCodeMeasures, OverallMeasures } from "@qualis/schema";
import { Analyzer, NewCodeDetector, QualityGate, SchemaValidator } from "../src/index.js";
import { gitPath } from "./git-path.js";

const analyze = Analyzer.analyze.bind(Analyzer);

const evaluateGate = QualityGate.evaluate.bind(QualityGate);

const detectNewCode = NewCodeDetector.detect.bind(NewCodeDetector);

const validate = SchemaValidator.validate.bind(SchemaValidator);

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI_DIR = path.resolve(here, "../../cli");
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@t",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@t",
};

for (const v of ["GITHUB_BASE_REF", "SYSTEM_PULLREQUEST_TARGETBRANCH", "CI_MERGE_REQUEST_TARGET_BRANCH_NAME"]) {
  delete env[v];
}

const git = (cwd: string, ...args: string[]) => execFileSync(gitPath(), args, { cwd, env, stdio: "pipe" }).toString();

function write(root: string, file: string, content: string) {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** Runs `fn` with CI variables set as given, restoring them afterwards. */
async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));

  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }

  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
}

const NO_CI = {
  GITHUB_BASE_REF: undefined,
  SYSTEM_PULLREQUEST_TARGETBRANCH: undefined,
  CI_MERGE_REQUEST_TARGET_BRANCH_NAME: undefined,
};

describe("quality gate without data", () => {
  const overall = {
    ratings: { reliability: "A", security: "A", maintainability: "A" },
    issues: {
      total: 0,
      blocker: 0,
      critical: 0,
      major: 0,
      minor: 0,
      info: 0,
      bugs: 0,
      vulnerabilities: 0,
      securityHotspots: 0,
      codeSmells: 0,
    },
    technicalDebtMinutes: 0,
    debtRatio: 0,
    coverage: null,
    tests: null,
    duplication: { duplicatedLines: 0, duplicatedBlocks: 0, duplicatedFiles: 0, duplicatedLinesDensity: 0 },
  } as unknown as OverallMeasures;
  const conditions = [
    { metric: "coverage" as const, operator: "lt" as const, threshold: 80 },
    { metric: "bugs" as const, scope: "new" as const, operator: "gt" as const, threshold: 0 },
  ];

  it("warns by default: no-data, with the reason, and the gate passes", () => {
    const result = evaluateGate({ name: "g", conditions }, overall, null, {
      coverage: "no file matches the coverage reports nothing/here.info",
      newCode: { status: "unavailable", message: "the clone is shallow" },
    });

    expect(result.status).toBe("passed");

    expect(result.conditions.map((c) => [c.status, c.onNoData, c.reason])).toEqual([
      ["no-data", "warn", "no file matches the coverage reports nothing/here.info"],
      ["no-data", "warn", "the clone is shallow"],
    ]);
  });

  it("fails the gate with onNoData: fail, from the gate, a condition or an override", () => {
    const fromGate = evaluateGate({ name: "g", conditions, onNoData: "fail" }, overall, null, {
      newCode: { status: "unavailable", message: "x" },
    });

    expect(fromGate.status).toBe("failed");
    expect(fromGate.conditions.map((c) => c.status)).toEqual(["failed", "failed"]);
    const perCondition = evaluateGate(
      { name: "g", conditions: [{ ...conditions[0], onNoData: "fail" }, conditions[1]] },
      overall,
      null,
      {
        newCode: { status: "unavailable", message: "x" },
      },
    );

    expect(perCondition.conditions.map((c) => c.status)).toEqual(["failed", "no-data"]);
    const strict = evaluateGate({ name: "g", conditions, onNoData: "ignore" }, overall, null, {
      onNoData: "fail",
      newCode: { status: "unavailable", message: "x" },
    });

    expect(strict.status).toBe("failed");
  });

  it("applies the default of CI to the other conditions, not to missing tests and coverage", () => {
    const tests = { metric: "testFailures" as const, operator: "gt" as const, threshold: 0 };
    const policies = (onNoData?: "fail") =>
      evaluateGate({ name: "g", conditions: [...conditions, tests], ...(onNoData && { onNoData }) }, overall, null, {
        onNoDataDefault: "fail",
        newCode: { status: "unavailable", message: "the clone is shallow" },
      }).conditions.map((c) => c.onNoData);

    expect(policies()).toEqual(["warn", "fail", "warn"]);
    expect(policies("fail")).toEqual(["fail", "fail", "fail"]);
  });

  it("never fails conditions that do not apply: new code on the reference branch, or disabled", () => {
    for (const status of ["reference-branch", "disabled"] as const) {
      const result = evaluateGate({ name: "g", conditions: [conditions[1]], onNoData: "fail" }, overall, null, {
        newCode: { status, message: "m" },
      });

      expect(result.status).toBe("passed");
      expect(result.conditions[0]).toMatchObject({ status: "no-data", onNoData: "ignore", reason: "m" });
    }

    const noNewLines = { ncloc: 0, coverage: null } as unknown as NewCodeMeasures;
    const covered = { ...overall, coverage: { coverage: 50 } } as unknown as OverallMeasures;
    const result = evaluateGate(
      {
        name: "g",
        conditions: [{ metric: "coverage", scope: "new", operator: "lt", threshold: 80 }],
        onNoData: "fail",
      },
      covered,
      noNewLines,
    );

    expect(result.conditions[0]).toMatchObject({
      status: "no-data",
      onNoData: "ignore",
      reason: "no new lines to cover",
    });
  });
});

describe("new-code detection in CI checkouts", () => {
  let origin: string;
  let work: string;

  beforeAll(() => {
    work = mkdtempSync(path.join(tmpdir(), "qualis-shallow-"));
    origin = path.join(work, "origin");
    mkdirSync(origin);
    git(origin, "init", "-q", "-b", "main");
    write(origin, "src/a.ts", "export const a = 1;\n");
    git(origin, "add", ".");
    git(origin, "commit", "-q", "-m", "one");
    write(origin, "src/b.ts", "export const b = 2;\n");
    git(origin, "add", ".");
    git(origin, "commit", "-q", "-m", "two");
    git(origin, "checkout", "-q", "-b", "feature");
    write(origin, "src/c.ts", "export function c(x: number) {\n  return x * 2;\n}\n");
    git(origin, "add", ".");
    git(origin, "commit", "-q", "-m", "three");
    git(origin, "checkout", "-q", "main");
  });

  afterAll(() => rmSync(work, { recursive: true, force: true }));

  const clone = (name: string, ...args: string[]) => {
    const dir = path.join(work, name);

    git(work, "clone", "-q", ...args, `file://${origin}`, dir);

    return dir;
  };

  it("detects new code in a full clone of a feature branch", async () => {
    const dir = clone("full", "--branch", "feature");
    const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

    expect(detection).toMatchObject({ status: "detected", baseline: { reference: "origin/main" } });
  });

  it("reports a shallow single-branch clone of a feature branch as unavailable", async () => {
    const dir = clone("shallow-feature", "--depth", "1", "--branch", "feature");
    const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

    expect(detection.status).toBe("unavailable");
    expect(detection.status !== "detected" && detection.message).toMatch(/shallow.*fetch-depth: 0/);
  });

  it("reports a pull request whose target branch is not fetched as unavailable", async () => {
    const dir = clone("shallow-pr", "--depth", "1", "--branch", "feature");
    const detection = await withEnv({ ...NO_CI, GITHUB_BASE_REF: "release" }, () => detectNewCode(dir, "auto"));

    expect(detection.status).toBe("unavailable");

    expect(detection.status !== "detected" && detection.message).toMatch(
      /"release" \(GITHUB_BASE_REF\) is not in the clone/,
    );
  });

  it("treats a shallow clone of the default branch as the reference branch", async () => {
    const dir = clone("shallow-main", "--depth", "1");
    const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

    expect(detection.status).toBe("reference-branch");
  });

  it("reports a missing merge base (history cut by the shallow clone) as unavailable", async () => {
    const dir = clone("shallow-both", "--depth", "1", "--no-single-branch", "--branch", "feature");
    const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

    expect(detection.status).toBe("unavailable");
    expect(detection.status !== "detected" && detection.message).toMatch(/no common commit.*shallow/);
  });

  describe("with an origin/HEAD that shares no commit, as after a rewritten history", () => {
    const withOldHead = (name: string, branch: string) => {
      const dir = clone(name, "--branch", branch);

      git(dir, "checkout", "-q", "--orphan", "old");
      git(dir, "commit", "-q", "-m", "old history");
      git(dir, "update-ref", "refs/remotes/origin/old", "HEAD");
      git(dir, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/old");
      git(dir, "checkout", "-q", branch);
      git(dir, "branch", "-q", "-D", "old");

      return dir;
    };

    it("compares with main", async () => {
      const dir = withOldHead("old-head-feature", "feature");
      const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

      expect(detection).toMatchObject({ status: "detected", baseline: { reference: "origin/main" } });
    });

    it("has no new code on main itself", async () => {
      const dir = withOldHead("old-head-main", "main");
      const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

      expect(detection).toEqual({
        status: "reference-branch",
        message: "HEAD is the reference branch origin/main: there is no new code",
      });
    });

    it("says that there is no common commit when no usual branch has one", async () => {
      const dir = withOldHead("old-head-alone", "feature");

      git(dir, "update-ref", "-d", "refs/remotes/origin/main");
      const detection = await withEnv(NO_CI, () => detectNewCode(dir, "auto"));

      expect(detection).toMatchObject({
        status: "unavailable",
        message: "HEAD and origin/old have no common commit in the clone",
      });
    });
  });

  it("warns in the report and keeps the gate visible; --strict (onNoData: fail) fails it", async () => {
    const dir = clone("shallow-analyze", "--depth", "1", "--branch", "feature");

    write(dir, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"] }));
    const run = (onNoData?: "fail") =>
      withEnv(NO_CI, () =>
        analyze({
          baseDir: dir,
          resolvePluginsFrom: [CLI_DIR],
          overrides: { testCommands: [], ...(onNoData && { onNoData }) },
        }),
      );
    const report = await run();

    expect(validate("report", report).errors).toEqual([]);
    expect(report.analysis.newCode).toBeNull();
    expect(report.analysis.newCodeStatus).toMatchObject({ status: "unavailable" });

    expect(
      report.diagnostics.some((d) => d.level === "warning" && /New code cannot be determined/.test(d.message)),
    ).toBe(true);

    expect(report.diagnostics.some((d) => d.source === "quality-gate" && /not evaluated/.test(d.message))).toBe(true);
    expect(report.qualityGate.status).toBe("passed");
    const newConditions = report.qualityGate.conditions.filter((c) => c.scope === "new");

    expect(newConditions.every((c) => c.status === "no-data" && c.onNoData === "warn")).toBe(true);
    const strict = await run("fail");

    expect(strict.qualityGate.status).toBe("failed");
  }, 60_000);
});

describe("coverage and test reports that do not match", () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "qualis-nodata-"));
    write(root, "src/a.ts", "export function a(x: number) {\n  return x + 1;\n}\n");
    write(root, "lcov.info", "SF:/elsewhere/other.ts\nDA:1,1\nend_of_record\n");
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const config = (extra: object) =>
    write(
      root,
      "qualis.config.json",
      JSON.stringify({
        plugins: ["@qualis/plugin-typescript"],
        newCode: { reference: null },
        qualityGate: { conditions: [{ metric: "coverage", operator: "lt", threshold: 30 }] },
        ...extra,
      }),
    );
  const run = (overrides: object = {}) =>
    analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], overrides: { testCommands: [], ...overrides } });

  it("stops when a report given explicitly (--coverage, --tests) matches no file", async () => {
    config({});

    await expect(run({ coverageReports: ["nothing/here.info"] })).rejects.toThrow(
      /Coverage report nothing\/here\.info: no such file/,
    );

    await expect(run({ testReports: ["nothing/*.xml"] })).rejects.toThrow(/Test report nothing\/\*\.xml: no such file/);
  }, 60_000);

  it("explains a configured report that matches nothing, and fails with onNoData: fail", async () => {
    config({ coverage: { reports: ["nothing/here.info"] } });
    const report = await run();

    expect(report.qualityGate.conditions[0]).toMatchObject({
      status: "no-data",
      onNoData: "warn",
      reason: "no file matches the coverage reports nothing/here.info",
    });

    config({
      coverage: { reports: ["nothing/here.info"] },
      qualityGate: { onNoData: "fail", conditions: [{ metric: "coverage", operator: "lt", threshold: 30 }] },
    });

    expect((await run()).qualityGate.status).toBe("failed");
  }, 60_000);

  it("explains a report that names none of the analysed files", async () => {
    config({ coverage: { reports: ["lcov.info"] } });
    const report = await run();

    expect(report.qualityGate.conditions[0].reason).toMatch(/name none of the analysed files/);

    expect(
      report.diagnostics.some((d) => d.level === "warning" && /name none of the analysed files/.test(d.message)),
    ).toBe(true);
  }, 60_000);
});

describe("the warning about conditions without data", () => {
  it("names the setting of the configuration that makes them fail", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-gate-text-"));

    try {
      write(root, "a.ts", "export const a = 1;\n");

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: ["@qualis/plugin-typescript"],
          newCode: { reference: null },
          dependencies: { enabled: false },
          qualityGate: { conditions: [{ metric: "testFailures", operator: "gt", threshold: 0 }] },
        }),
      );

      const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });

      expect(report.diagnostics.filter((d) => d.source === "quality-gate").map((d) => d.message)).toEqual([
        '1 condition(s) were not evaluated for lack of data and do not fail the gate: testFailures (overall): no test report is configured (tests.reports). Set qualityGate.onNoData to "fail" (or run with --strict) to fail it',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
