import type { ActiveRule, DependencyReport, EnvironmentReport, Issue, Report } from "@qualis/schema";
import { counts, coverage, file, fn, issue, report, rule, sha256 } from "./demo-report.ts";

// The project with every kind of data: "Web shop". Its files are written to disk by demo-workspace.ts.

const TOTAL = `import { rate } from "./rates";

/** The total of a cart, taxes included. */
export function total(items: Item[], country: string): number {
  let sum = 0;

  for (const item of items) {
    sum += item.price * item.quantity;
  }

  if (country === "IT" && sum > 100) {
    return sum * 1.22;
  }

  return sum * rate(country); // rounded by the caller
}

const eval1 = eval("total");

export class Cart {
  /* the items, in the order they were added */
  items: Item[] = [];

  add(item: Item): void {
    this.items.push(item);
  }
}
`;

const LEGACY = TOTAL.replace("taxes included", "without taxes");
const SESSION = 'const password = "hunter2";\n\nexport const open = (user: string) => `${user}:${password}`;\n';

/** The sources on disk, by path. "legacy.ts" is not the text that was analysed. */
export const SHOP_SOURCES: Record<string, string | Buffer> = {
  "src/cart/total.ts": TOTAL,
  "src/cart/legacy.ts": `// changed after the analysis\n${LEGACY}`,
  "src/api/client.ts": 'export const get = (url: string) => fetch(url);\n\nexport const base = "/api";\n',
  "src/assets/logo.ts": Buffer.from([0x89, 0x50, 0x00, 0x47]),
  "src/assets/big.ts": `${"// a generated line\n".repeat(110_000)}`,
  "src/util/clean.ts": "export const clean = true;\n",
};

const weakHash = rule("typescript:no-weak-hash", "vulnerability", "critical", {
  name: "Weak hash algorithms should not be used",
  effortMinutes: 30,
  description: "Finds `md5` and `sha1` where a hash protects something.",
  exceptions: "Checksums of files are not reported.",
  noncompliantExample: 'createHash("md5");',
  compliantExample: 'createHash("sha256");',
  equivalents: { dotnet: ["CA5350", "CA5351"], eslint: ["no-weak-hash"], other: ["X1"] },
  supersedes: ["typescript:old-hash"],
});

const complexity = rule("typescript:cognitive-complexity", "code-smell", "major", {
  name: "Functions should not be too complex",
  effortMinutes: 60,
  defaultSeverity: "critical",
  params: [
    { name: "max", description: "The highest complexity allowed.", type: "integer", default: 15 },
    { name: "countNested", description: "Counts nested functions.", type: "boolean", default: true },
  ],
  paramValues: { max: 10 },
});

const imported = rule("external:semgrep:sql", "bug", "blocker", {
  name: "SQL built from text",
  plugin: "external",
  external: { tool: "Semgrep", ruleId: "sql", helpUri: "https://example.com/sql" },
});

const LISTED = [
  weakHash,
  complexity,
  imported,
  rule("typescript:no-eval", "security-hotspot", "critical", { supersedes: ["eslint:no-eval"] }),
  rule("typescript:no-empty", "bug", "minor"),
  rule("typescript:no-unused", "code-smell", "info", { effortMinutes: 2 }),
  rule("typescript:max-params", "code-smell", "minor"),
  rule("typescript:no-duplicate-string", "code-smell", "minor"),
  rule("typescript:no-hardcoded-password", "vulnerability", "blocker"),
  rule("typescript:prefer-const", "code-smell", "info"),
];

/** More rules than the list shows at once. */
const QUIET = Array.from({ length: 100 }, (_, i) =>
  rule(`demo:quiet-${String(i + 1).padStart(3, "0")}`, "code-smell", "info", { languages: ["csharp"] }),
);

const at = (index: number): ActiveRule => LISTED[index % LISTED.length] ?? weakHash;

const TOTAL_ISSUES = [
  issue(complexity, "src/cart/total.ts", 4, {
    range: { startLine: 4, startColumn: 17, endLine: 4, endColumn: 22 },
    isNew: true,
  }),
  issue(at(4), "src/cart/total.ts", 7, { range: { startLine: 7, startColumn: 3, endLine: 9, endColumn: 4 } }),
  issue(at(3), "src/cart/total.ts", 18, {
    message: "`eval` runs any text it is given.",
    range: { startLine: 18, startColumn: 15, endLine: 18, endColumn: 28 },
    isNew: true,
  }),
  issue(at(5), "src/cart/total.ts", 18, { range: { startLine: 18, startColumn: 7, endLine: 18, endColumn: 12 } }),
];

const GENERATED_PATHS = Array.from({ length: 7 }, (_, i) => `src/pages/page-${i + 1}.ts`);

const ISSUES: Issue[] = [
  ...TOTAL_ISSUES,
  issue(at(8), "src/api/session.ts", 1),
  issue(at(0), "src/api/client.ts", 1, { isNew: true }),
  issue(at(1), "src/cart/legacy.ts", 5),
  issue(at(2), "src/removed.ts", 3, { range: { startLine: 3, startColumn: 1, endLine: 5, endColumn: 2 } }),
  issue(at(6), "index.ts", 1),
  ...GENERATED_PATHS.flatMap((path, i) => Array.from({ length: 6 }, (_, k) => issue(at(i + k), path, 2 * k + 1))),
];

const issuesOf = (path: string) => ISSUES.filter((i) => i.path === path);

/** What the issues of a file add to its measures. */
const measured = (path: string, duplicatedLines = 0) => ({
  measures: {
    issues: issuesOf(path).length,
    duplicatedLines,
    technicalDebtMinutes: issuesOf(path).reduce((sum, i) => sum + i.effortMinutes, 0),
  },
});

const FILES = [
  file("src/cart/total.ts", 28, {
    ...measured("src/cart/total.ts", 12),
    sha256: sha256(TOTAL),
    functions: [fn("total", 4, 12, 18), fn("Cart.add", 24, 1, 82)],
    newLines: [4, 5, 11, 12, 18],
    coverage: {
      coveredLines: [5, 7, 8, 11, 15],
      uncoveredLines: [12, 18, 25],
      partialLines: [{ line: 11, covered: 1, total: 4 }],
    },
  }),
  file("src/cart/legacy.ts", 28, {
    ...measured("src/cart/legacy.ts", 12),
    sha256: sha256(LEGACY),
    functions: [fn("legacyTotal", 4, 55, 6)],
    coverage: { coveredLines: [5, 7, 8, 9, 11, 12, 15, 16, 17], uncoveredLines: [18], partialLines: [] },
  }),
  file("src/api/client.ts", 3, { ...measured("src/api/client.ts"), functions: [fn("get", 1, 24, 45)] }),
  file("src/api/session.ts", 3, {
    ...measured("src/api/session.ts"),
    source: SESSION,
    coverage: { coveredLines: [], uncoveredLines: [1, 3], partialLines: [], notInReports: true },
  }),
  file("src/removed.ts", 9, {
    ...measured("src/removed.ts"),
    coverage: { coveredLines: [1, 2], uncoveredLines: [3], partialLines: [] },
  }),
  file("src/assets/logo.ts", 1),
  file("src/assets/big.ts", 110_000, { measures: { ncloc: 40 } }),
  file("src/util/clean.ts", 1, { sha256: sha256("export const clean = true;\n") }),
  file("index.ts", 4, { ...measured("index.ts"), language: "javascript" }),
  file("server/Program.cs", 40, { language: "csharp", plugin: "csharp", functions: [fn("Main", 3, 3, null)] }),
  file("lib/unknown.zig", 12, { language: "zig", plugin: "zig" }),
  file("test/total.test.ts", 30, { test: true }),
  ...GENERATED_PATHS.map((path, i) =>
    file(path, 20 + i, {
      ...measured(path),
      functions: [fn(`page${i + 1}`, 1, i + 1, 90 - i)],
      coverage: { coveredLines: [1, 3, 5, 7], uncoveredLines: [9, 11].slice(0, i % 3), partialLines: [] },
    }),
  ),
];

const ENVIRONMENT: EnvironmentReport = {
  variables: [
    { name: "PORT", hasDefault: true, isNew: false, references: [{ path: "index.ts", line: 3 }] },
    {
      name: "SHOP_DATABASE_URL",
      hasDefault: false,
      isNew: true,
      references: [
        { path: "src/cart/total.ts", line: 7 },
        { path: ".env.example", line: 1 },
      ],
    },
  ],
  unnamedReads: [{ path: "index.ts", line: 9 }],
};

const DEPENDENCIES: DependencyReport = {
  manifests: [
    { path: "pnpm-lock.yaml", ecosystem: "npm", kind: "pnpm lockfile", packages: 120 },
    { path: "server/Server.csproj", ecosystem: "NuGet", kind: ".NET project file", packages: 3 },
  ],
  packages: 123,
  sources: [
    { id: "osv", name: "OSV.dev", status: "ok", checked: 123, total: 123, fromCache: 100 },
    {
      id: "github",
      name: "GitHub Advisory Database",
      status: "partial",
      checked: 60,
      total: 123,
      fromCache: 0,
      staleSince: "2026-11-20T00:00:00Z",
      message: "The rate limit was reached.",
    },
    { id: "nvd", name: "NIST NVD", status: "failed", checked: 0, total: 2, fromCache: 0, message: "No answer." },
  ],
  vulnerabilities: [
    {
      id: "CVE-2026-0001",
      aliases: ["CVE-2026-0001", "GHSA-aaaa-bbbb-cccc"],
      ecosystem: "npm",
      package: "left-pad",
      version: "1.0.0",
      locations: [{ path: "pnpm-lock.yaml", line: 12 }],
      direct: true,
      severity: "high",
      cvss: { version: "3.1", score: 7.5, vector: "CVSS:3.1/AV:N", source: "nvd" },
      summary: "Pads without end.",
      affectedVersions: "<1.3.0",
      fixedVersion: "1.3.0",
      sources: ["osv", "github"],
      references: ["https://example.com/advisory"],
    },
    {
      id: "MAL-2026-2",
      aliases: ["MAL-2026-2"],
      ecosystem: "npm",
      package: "evil",
      version: "6.6.6",
      locations: [{ path: "pnpm-lock.yaml", line: 40 }],
      direct: false,
      dev: true,
      severity: "unknown",
      summary: "Sends the environment away.",
      fixedVersion: null,
      malicious: true,
      sources: ["osv"],
      references: [],
    },
    {
      id: "GHSA-dddd-eeee-ffff",
      aliases: ["GHSA-dddd-eeee-ffff"],
      ecosystem: "NuGet",
      package: "Old.Json",
      version: "2.0.0",
      locations: [{ path: "server/Server.csproj", line: 7 }],
      severity: "medium",
      summary: "Reads too much.",
      sources: ["github"],
      references: ["https://example.com/json"],
      ignored: { reason: "Not reachable from the shop.", until: "2027-01-31" },
    },
  ],
};

const NEW_ISSUES = ISSUES.filter((i) => i.isNew);

/** The report of an analysis of the shop; the older ones differ in when, how much and whether the gate passed. */
export function shopReport(
  finishedAt: string,
  revision: string,
  vary: { extraDebt?: number; passed?: boolean } = {},
): Report {
  const passed = vary.passed ?? false;
  const base = report({
    key: "web-shop",
    name: "Web shop",
    finishedAt,
    files: FILES,
    issues: vary.extraDebt ? ISSUES.slice(vary.extraDebt) : ISSUES,
    rules: [...LISTED, ...QUIET],
    analysis: {
      vcs: { type: "git", revision, branch: "main", dirty: false },
      newCode: { reference: "origin/main", baseRevision: "0123456789abcdef0123456789abcdef01234567" },
    },
    gate: {
      name: "Shop gate",
      status: passed ? "passed" : "failed",
      conditions: [
        {
          metric: "securityRating",
          scope: "new",
          operator: "gt",
          threshold: "A",
          actual: "D",
          status: passed ? "passed" : "failed",
        },
        {
          metric: "coverage",
          scope: "new",
          operator: "lt",
          threshold: 80,
          actual: 62.5,
          status: passed ? "passed" : "failed",
        },
        { metric: "coverage", scope: "overall", operator: "lt", threshold: 60, actual: 78.4, status: "passed" },
        {
          metric: "technicalDebtMinutes",
          scope: "overall",
          operator: "gt",
          threshold: 3000,
          actual: 900,
          status: "passed",
        },
        { metric: "bugs", scope: "overall", operator: "gt", threshold: 100, actual: 12, status: "passed" },
        { metric: "testFailures", scope: "overall", operator: "gt", threshold: 0, actual: null, status: "no-data" },
        { metric: "branchCoverage", scope: "overall", operator: "lt", threshold: 50, actual: null, status: "no-data" },
        {
          metric: "duplicatedLinesDensity",
          scope: "new",
          operator: "gt",
          threshold: 3,
          actual: null,
          status: "no-data",
        },
        {
          metric: "uncheckedDependencies",
          scope: "overall",
          operator: "gt",
          threshold: 0,
          actual: null,
          status: "no-data",
          onNoData: "warn",
          reason: "a source did not answer",
        },
      ],
    },
    overall: {
      ratings: { reliability: "E", security: "D", maintainability: "B" },
      debtRatio: 7.42,
      coverage: coverage(41, 52, 4, 1),
      tests: { total: 40, passed: 36, failed: 2, errors: 1, skipped: 1, durationMs: 5300, successDensity: 92.3 },
      testCode: { files: 1, lines: 30, ncloc: 24 },
    },
    more: {
      coverageReports: ["coverage/lcov.info", "server/coverage.xml"],
      dependencies: DEPENDENCIES,
      environment: ENVIRONMENT,
      duplications: [
        {
          id: "dup-1",
          tokens: 88,
          occurrences: [
            { path: "src/cart/total.ts", startLine: 5, endLine: 16 },
            { path: "src/cart/legacy.ts", startLine: 5, endLine: 16 },
          ],
        },
      ],
      diagnostics: [
        {
          level: "warning",
          source: "security",
          message: "The link leaves the repository: not followed.",
          path: "src/outside",
        },
        { level: "warning", source: "security", message: "tests.run was not run: the project is not trusted." },
        { level: "warning", source: "dependencies", message: "NIST NVD did not answer." },
        ...Array.from({ length: 7 }, (_, i) => ({
          level: "info" as const,
          source: "core",
          message: `Message ${i + 1}.`,
        })),
      ],
    },
  });

  base.measures.newCode = {
    lines: 48,
    ncloc: 36,
    issues: counts(NEW_ISSUES),
    ratings: { reliability: "A", security: "D", maintainability: "C" },
    technicalDebtMinutes: 60,
    debtRatio: 12.5,
    duplicatedLines: 4,
    duplicatedLinesDensity: 8.3,
    coverage: coverage(5, 8),
  };

  return base;
}
