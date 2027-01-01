import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Analyzer } from "../packages/core/src/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = { "src/half.ts": "export const half = (n: number): number => n / 2;\n" };
const TEST = { "test/half.test.ts": 'import "../src/half.js";\n' };
const projects: string[] = [];

afterEach(() => {
  for (const dir of projects.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The conditions without data, or failed, for a project with these files and the configuration of this repository. */
async function openConditions(files: Record<string, string>): Promise<string[]> {
  const dir = mkdtempSync(path.join(tmpdir(), "qualis-own-gate-"));

  projects.push(dir);
  copyFileSync(path.join(root, "qualis.config.json"), path.join(dir, "qualis.config.json"));

  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  }

  const report = await Analyzer.analyze({
    baseDir: dir,
    resolvePluginsFrom: [path.join(root, "packages/cli")],
    overrides: { dependencies: { enabled: false } },
  });

  return report.qualityGate.conditions
    .filter(({ status }) => status !== "passed")
    .map((c) => [c.metric, c.scope, c.status, c.onNoData].filter(Boolean).join(" "));
}

describe("the quality gate of this repository", () => {
  it.each([
    ["has no tests", SOURCE],
    ["has tests but no reports of them", { ...SOURCE, ...TEST }],
  ])("only warns when a project is not in git and %s", async (_, files) => {
    expect(await openConditions(files)).toEqual([
      "issues new no-data warn",
      "securityHotspots new no-data warn",
      "coverage new no-data warn",
      "duplicatedLinesDensity new no-data warn",
      "coverage overall no-data warn",
      "testFailures overall no-data warn",
    ]);
  });

  it("fails on a failed test and on a low coverage", async () => {
    const conditions = await openConditions({
      ...SOURCE,
      ...TEST,
      "coverage/lcov.info": "SF:src/half.ts\nDA:1,0\nend_of_record\n",
      "reports/junit.xml":
        '<testsuites><testsuite name="half"><testcase name="halves"><failure message="no"/></testcase></testsuite></testsuites>',
    });

    expect(conditions).toContain("coverage overall failed");
    expect(conditions).toContain("testFailures overall failed");
  });
});
