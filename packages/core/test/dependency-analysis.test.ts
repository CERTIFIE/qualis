import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { Analyzer, SarifExport, SchemaValidator, type FetchLike } from "../src/index.js";
import {
  CLI_DIR,
  write,
  PACKAGE_LOCK,
  GITHUB_ADVISORIES,
  json,
  testClock,
  fakeFetch,
  failingFetch,
} from "./dependency-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const toSarif = SarifExport.of.bind(SarifExport);
const validate = SchemaValidator.validate.bind(SchemaValidator);

describe("analyze with dependencies (1 of 2)", () => {
  it("raises vulnerability issues on the manifest lines, in the report and in SARIF", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-e2e-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: ["@qualis/plugin-typescript"],
          newCode: { reference: null },
          dependencies: { cacheDir: null },
        }),
      );

      process.env["NVD_API_KEY"] = "test";
      const report = await analyze({
        baseDir: root,
        resolvePluginsFrom: [CLI_DIR],
        fetch: fakeFetch(),
        clock: testClock(),
      });

      expect(validate("report", report).errors).toEqual([]);
      const issues = report.issues.filter((i) => i.ruleId === "dependencies:vulnerable-dependency");

      expect(issues.map((i) => `${i.path}:${i.range.startLine}:${i.severity}`)).toEqual([
        "package-lock.json:12:major",
        "package-lock.json:12:major",
      ]);

      expect(issues[0].tags).toContain("CVE-2020-8203");
      expect(report.measures.overall.issues.vulnerabilities).toBe(2);
      expect(report.measures.overall.ratings.security).not.toBe("A");
      expect(report.rules.some((r) => r.id === "dependencies:vulnerable-dependency")).toBe(true);
      expect(report.dependencies?.vulnerabilities).toHaveLength(2);
      const sarif = toSarif(report) as { runs: { results: { ruleId: string }[] }[] };

      expect(sarif.runs[0].results.filter((r) => r.ruleId === "dependencies:vulnerable-dependency")).toHaveLength(2);
    } finally {
      delete process.env["NVD_API_KEY"];
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("can be turned off", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-off-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: ["@qualis/plugin-typescript"],
          newCode: { reference: null },
          dependencies: { enabled: false },
        }),
      );

      const report = await analyze({
        baseDir: root,
        resolvePluginsFrom: [CLI_DIR],
        fetch: failingFetch,
        clock: testClock(),
      });

      expect(report.dependencies).toBeUndefined();

      expect(report.diagnostics).toContainEqual({
        level: "info",
        source: "dependencies",
        message: "Dependency vulnerability check disabled",
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails the default gate on a critical CVE on the default branch (no new code)", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-critical-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: ["@qualis/plugin-typescript"],
          newCode: { reference: null },
          dependencies: { cacheDir: null, sources: ["github"] },
        }),
      );

      const critical: FetchLike = async (url, init) =>
        new URL(url).host === "api.github.com" && new URL(url).searchParams.get("ecosystem") === "npm"
          ? json([{ ...GITHUB_ADVISORIES[1], severity: "critical" }])
          : fakeFetch()(url, init);
      const report = await analyze({
        baseDir: root,
        resolvePluginsFrom: [CLI_DIR],
        fetch: critical,
        clock: testClock(),
      });

      expect(report.measures.overall.ratings.security).toBe("D");
      const condition = report.qualityGate.conditions.find(
        (c) => c.metric === "securityRating" && c.scope === "overall",
      )!;

      expect(condition).toMatchObject({ status: "failed", actual: "D", threshold: "C" });
      expect(report.qualityGate.status).toBe("failed");
      // Code scanning ranks the alert by its rule: the critical issue gets a rule variant with a critical score.
      const sarif = toSarif(report) as {
        runs: {
          tool: { driver: { rules: { id: string; properties: Record<string, unknown> }[] } };
          results: { ruleId: string; properties: Record<string, unknown> }[];
        }[];
      };
      const result = sarif.runs[0].results.find((r) => r.ruleId.startsWith("dependencies:"))!;

      expect(result.ruleId).toBe("dependencies:vulnerable-dependency/critical");
      expect(result.properties["security-severity"]).toBe("9.0");

      expect(sarif.runs[0].tool.driver.rules.find((r) => r.id === result.ruleId)!.properties["security-severity"]).toBe(
        "9.0",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("analyze with dependencies (2 of 2)", () => {
  it("does not show a passing security condition when no source could check the dependencies", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-unchecked-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);

      write(
        root,
        "qualis.config.json",
        JSON.stringify({
          plugins: ["@qualis/plugin-typescript"],
          newCode: { reference: null },
          dependencies: { cacheDir: null, timeoutSeconds: 1 },
        }),
      );

      const report = await analyze({
        baseDir: root,
        resolvePluginsFrom: [CLI_DIR],
        fetch: failingFetch,
        clock: testClock(),
      });

      expect(report.measures.overall.uncheckedDependencies).toBe(2);
      const condition = report.qualityGate.conditions.find(
        (c) => c.metric === "securityRating" && c.scope === "overall",
      )!;

      expect(condition).toMatchObject({ status: "no-data", actual: "A", onNoData: "warn" });
      expect(condition.reason).toMatch(/^2 of 2 dependency version\(s\) were not checked/);

      expect(report.diagnostics.some((d) => d.source === "quality-gate" && d.message.includes("not checked"))).toBe(
        true,
      );

      const strict = await analyze({
        baseDir: root,
        resolvePluginsFrom: [CLI_DIR],
        fetch: failingFetch,
        clock: testClock(),
        overrides: { onNoData: "fail" },
      });

      expect(strict.qualityGate.status).toBe("failed");

      expect(
        strict.qualityGate.conditions.find((c) => c.metric === "securityRating" && c.scope === "overall")!.status,
      ).toBe("failed");

      expect(validate("report", strict).errors).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
