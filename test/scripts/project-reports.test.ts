import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { coverageOf, testsOf, writeProjectReports } from "../../scripts/project-reports.mjs";

const record = (file: string) => `TN:\nSF:${file}\nDA:1,1\nLF:1\nLH:1\nend_of_record\n`;
const suite = (file: string) =>
  `    <testsuite name="${file}" tests="1">\n        <testcase name="a &gt; b">\n        </testcase>\n    </testsuite>\n`;
const report = (...suites: string[]) =>
  `<?xml version="1.0"?>\n<testsuites tests="2">\n${suites.join("")}</testsuites>\n`;

let root: string;

const write = (file: string, content: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
};
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-reports-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("the reports of one project", () => {
  it("hold its records only, with paths from its folder", () => {
    const lcov = record("packages/core/src/a.ts") + record("packages/core-extra/src/a.ts") + record("scripts/b.mjs");

    expect(coverageOf(lcov, "packages/core")).toBe(record("src/a.ts"));
    expect(coverageOf(lcov, "docs")).toBe("");
  });

  it("are the same for a report written on Windows", () => {
    expect(coverageOf(record("packages\\core\\src\\a.ts").replaceAll("\n", "\r\n"), "packages/core")).toBe(
      record("src/a.ts"),
    );
  });

  it("hold its test suites only", () => {
    const junit = report(suite("docs/test/a.test.ts"), suite("packages/core/test/a.test.ts"), suite("test/a.test.ts"));
    const core = testsOf(junit, "packages/core");

    expect(core.match(/<testsuite name="[^"]*"/g)).toEqual(['<testsuite name="packages/core/test/a.test.ts"']);
    expect(core).toContain('<testcase name="a &gt; b">');
    expect(core.endsWith("</testsuite>\n</testsuites>\n")).toBe(true);
    expect(testsOf(junit, "packages/cli")).toBe("");
  });
});

describe("writeProjectReports", () => {
  it("writes them in each project, and removes those of an earlier run where there are none", () => {
    write("packages/core/package.json", "{}");
    write("plugins/demo/package.json", "{}");
    write("plugins/demo/coverage/lcov.info", "old");
    write("docs/package.json", "{}");
    write("coverage/lcov.info", record("packages/core/src/a.ts"));
    write("reports/junit.xml", report(suite("docs/test/a.test.ts")));

    expect(writeProjectReports(root)).toEqual([path.join("packages", "core"), "docs"]);
    expect(read("packages/core/coverage/lcov.info")).toBe(record("src/a.ts"));
    expect(existsSync(path.join(root, "packages/core/reports/junit.xml"))).toBe(false);
    expect(read("docs/reports/junit.xml")).toContain("docs/test/a.test.ts");
    expect(existsSync(path.join(root, "plugins/demo/coverage/lcov.info"))).toBe(false);
  });
});
