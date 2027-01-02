import { execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { coverage, file, fn, issue, report, rule } from "./demo-report.ts";
import { SHOP_SOURCES, shopReport } from "./demo-shop.ts";

/** The time the screens are looked at: a little after the last analysis. */
export const DEMO_NOW = "2026-12-01T12:00:00.000Z";

const GIT_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PATH: process.env.PATH,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "Demo",
  GIT_AUTHOR_EMAIL: "demo@example.com",
  GIT_COMMITTER_NAME: "Demo",
  GIT_COMMITTER_EMAIL: "demo@example.com",
};

/** A folder with demo projects, always the same: also the commits have fixed dates, so fixed ids. */
export class DemoWorkspace {
  readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  /** Writes every project; the folder must be new. */
  write(): void {
    this.shop();
    this.platform();
    this.libraries();
    this.docs();
    this.put("empty-suite/.qualis/solution.json", { schemaVersion: "1.0.0", name: "Empty suite", members: [] });
  }

  /** Adds the projects that need care: one whose reports cannot be read, one with commas in its paths. */
  addEdgeCases(): void {
    this.put("broken-app/.qualis/report.json", "{ not json");
    this.put("broken-app/.qualis/history/20261101T100000000Z.json", { hello: "world" });
    const smell = rule("typescript:max-params", "code-smell", "minor");
    const paths = ["src/a,b/one,two.ts", "src/a/plain.ts", "src/one.ts"];

    this.analyses("commas", [
      report({
        key: "commas",
        name: "Commas",
        finishedAt: "2026-11-20T08:00:00.000Z",
        files: paths.map((name) => file(name, 20)),
        rules: [smell],
        issues: paths.map((name) => issue(smell, name, 1)),
      }),
    ]);
  }

  /**
   * Adds compliance evidence: four to the shop, the second latest only as PDF, the third with a report that cannot be
   * read; one to each project of the platform. Also what is no evidence: a folder without a document, a link.
   */
  addEvidence(): void {
    const revision = "0123456789abcdef0123456789abcdef01234567";
    const shop = (day: string) => shopReport(`2026-11-${day}T10:00:00.000Z`, revision, { passed: day === "24" });

    this.evidence("web-shop", "aaaa00000010", shop("10"));
    this.evidence("web-shop", "aaaa00000017", "{ not json");
    this.evidence("web-shop", "aaaa00000024", shop("24"), ["pdf"]);
    this.evidence("web-shop", "aaaa00000030", shop("30"));
    this.put("web-shop/.qualis/evidence/no-document/report.json", "{}");
    symlinkSync("aaaa00000030", path.join(this.root, "web-shop/.qualis/evidence/linked"));

    for (const [folder, day] of [
      ["api", "20"],
      ["worker", "21"],
    ] as const) {
      const one = report({
        key: folder,
        name: folder,
        finishedAt: `2026-11-${day}T08:00:00.000Z`,
        files: [file("a.ts", 9)],
      });

      this.evidence(`platform/${folder}`, `bbbb000000${day}`, one);
    }
  }

  private evidence(folder: string, id: string, data: Report | string, formats = ["html", "pdf"]): void {
    this.put(`${folder}/.qualis/evidence/${id}/report.json`, data);

    for (const format of formats) {
      this.put(`${folder}/.qualis/evidence/${id}/evidence.${format}`, `<h1>${id} as ${format}</h1>`);
    }
  }

  private put(name: string, content: string | Buffer | object): void {
    const target = path.join(this.root, name);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, typeof content === "string" || Buffer.isBuffer(content) ? content : JSON.stringify(content));
  }

  /** Writes the analyses of a project, oldest first, as `qualis analyze` does. */
  private analyses(folder: string, reports: Report[]): void {
    for (const one of reports) {
      this.put(`${folder}/.qualis/history/${one.analysis.finishedAt.replaceAll(/[-:.]/g, "")}.json`, one);
    }

    this.put(`${folder}/.qualis/report.json`, reports.at(-1) ?? {});
  }

  private git(folder: string, args: string[], date = "2026-11-30T09:00:00Z"): string {
    return execFileSync("/usr/bin/git", ["-C", path.join(this.root, folder), ...args], {
      encoding: "utf8",
      env: { ...GIT_ENV, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    }).trim();
  }

  /** Commits a new line of a file and returns the commit. */
  private commit(folder: string, name: string, date: string): string {
    this.put(`${folder}/${name}`, `${date}\n`);
    this.git(folder, ["add", name], date);
    this.git(folder, ["commit", "-q", "-m", `Change ${name}`], date);

    return this.git(folder, ["rev-parse", "HEAD"], date);
  }

  /** Every kind of data; analysed two commits ago. */
  private shop(): void {
    for (const [name, content] of Object.entries(SHOP_SOURCES)) {
      this.put(`web-shop/${name}`, content);
    }

    this.git("web-shop", ["init", "-q", "-b", "main"]);
    const revision = this.commit("web-shop", "CHANGES", "2026-11-28T09:00:00Z");

    this.commit("web-shop", "CHANGES", "2026-11-30T09:00:00Z");
    this.commit("web-shop", "CHANGES", "2026-11-30T15:00:00Z");

    this.analyses("web-shop", [
      shopReport("2026-11-10T10:00:00.000Z", revision, { extraDebt: 12, passed: true }),
      shopReport("2026-11-17T10:00:00.000Z", revision, { extraDebt: 6 }),
      shopReport("2026-11-24T10:00:00.000Z", revision, { extraDebt: 9, passed: true }),
      shopReport("2026-11-30T10:00:00.000Z", revision),
    ]);

    // Two files that are not reports: the Projects page says so.
    this.put("web-shop/.qualis/history/broken.json", "{ not json");
    this.put("web-shop/.qualis/history/other.json", { hello: "world" });
  }

  /** A solution: one project passes and its branch was rebased, the other fails and has no coverage nor tests. */
  private platform(): void {
    mkdirSync(path.join(this.root, "platform"), { recursive: true });
    this.git("platform", ["init", "-q", "-b", "main"]);
    this.commit("platform", "api/README", "2026-11-20T09:00:00Z");
    const rebased = this.commit("platform", "api/CHANGES", "2026-11-21T09:00:00Z");

    this.git("platform", ["reset", "-q", "--hard", "HEAD~1"]);
    const current = this.commit("platform", "api/CHANGES", "2026-11-22T09:00:00Z");
    const smell = rule("typescript:max-params", "code-smell", "minor");
    const files = [
      file("src/index.ts", 120, { functions: [fn("start", 1, 6, 60)] }),
      file("src/routes/users.ts", 80, { functions: [fn("list", 1, 3, 71)] }),
    ];

    // More analyses than a chart shows.
    this.analyses(
      "platform/api",
      Array.from({ length: 34 }, (_, i) =>
        report({
          key: "platform-api",
          name: "Platform API",
          project: { tags: ["backend", "api"], tagFiles: { backend: "package.json", api: "src/index.ts" } },
          finishedAt: new Date(Date.UTC(2026, 9, 25 + i, 8)).toISOString(),
          files,
          rules: [smell],
          issues: Array.from({ length: 1 + (i % 4) }, (_, k) => issue(smell, "src/index.ts", k + 1)),
          analysis: {
            vcs: { type: "git", revision: rebased, branch: "main", dirty: false },
            newCodeStatus: { status: "reference-branch", message: "this is the reference branch" },
          },
          overall: { coverage: coverage(180, 200, 20, 15), debtRatio: 0.4 },
        }),
      ),
    );

    const crash = rule("csharp:null-dereference", "bug", "critical");

    this.analyses("platform/worker", [
      report({
        key: "platform-worker",
        name: "Platform worker",
        project: { tags: ["backend", "database"] },
        finishedAt: "2026-11-29T08:00:00.000Z",
        files: [file("Worker.cs", 60, { language: "csharp", plugin: "csharp" })],
        rules: [crash],
        issues: [issue(crash, "Worker.cs", 12)],
        analysis: {
          vcs: { type: "git", revision: current, branch: "main", dirty: false },
          parameters: {
            ratings: { developmentCostMinutesPerLine: 30, maintainabilityThresholds: [5, 10, 20, 50] },
            duplication: { enabled: false, minTokens: 100, minLines: 10 },
            coverage: { missingFiles: "uncovered" },
          },
          missingData: {
            tests: {
              reason: "not-configured",
              message: "The configuration names no test report.",
              fix: "Run dotnet test --logger trx and set tests.reports.",
              runner: { name: "dotnet", command: "dotnet test --logger trx", reports: ["**/*.trx"] },
            },
            coverage: { reason: "no-match", message: "No file matches coverage/*.xml.", fix: "Check the pattern." },
          },
        },
        gate: {
          name: "Qualis default",
          status: "failed",
          conditions: [
            {
              metric: "reliabilityRating",
              scope: "overall",
              operator: "gt",
              threshold: "A",
              actual: "D",
              status: "failed",
            },
          ],
        },
        overall: { ratings: { reliability: "D", security: "A", maintainability: "A" }, debtRatio: 0 },
      }),
    ]);

    this.put("platform/legacy/README", "listed by the solution, never analysed");

    this.put("platform/.qualis/solution.json", {
      schemaVersion: "1.0.0",
      name: "Platform",
      members: ["api", "worker", "legacy"].map((name) => ({ path: name, key: `platform-${name}`, name })),
    });
  }

  /** A solution of one project, which passes. */
  private libraries(): void {
    this.analyses("libraries/dates", [
      report({
        key: "dates",
        name: "Dates",
        finishedAt: "2026-11-12T08:00:00.000Z",
        files: [file("index.ts", 20)],
        overall: { coverage: coverage(20, 20) },
      }),
    ]);

    this.put("libraries/.qualis/solution.json", {
      schemaVersion: "1.0.0",
      name: "Libraries",
      members: [{ path: "dates", key: "dates", name: "Dates" }],
    });
  }

  /** Nothing to report: no issue, no duplication, every test passing, new code that is clean. */
  private docs(): void {
    const clean = report({
      key: "docs-site",
      name: "Docs site",
      finishedAt: "2026-11-30T18:00:00.000Z",
      files: [file("src/page.ts", 40, { functions: [fn("render", 1, 2, 88)] })],
      analysis: {
        newCode: { reference: "origin/main", baseRevision: "89abcdef0123456789abcdef0123456789abcdef" },
        parameters: {
          ratings: { developmentCostMinutesPerLine: 30, maintainabilityThresholds: [5, 10, 20, 50] },
          duplication: { enabled: true, minTokens: 100, minLines: 10 },
          coverage: { missingFiles: "uncovered" },
        },
      },
      overall: {
        debtRatio: 0,
        coverage: coverage(20, 25),
        tests: { total: 4, passed: 4, failed: 0, errors: 0, skipped: 0, durationMs: 120, successDensity: 100 },
      },
      more: {
        environment: { variables: [], unnamedReads: [] },
        dependencies: {
          manifests: [],
          packages: 0,
          sources: [
            { id: "osv", name: "OSV.dev", status: "ok", checked: 0, total: 0, fromCache: 0 },
            { id: "nvd", name: "NIST NVD", status: "disabled", checked: 0, total: 0, fromCache: 0 },
          ],
          vulnerabilities: [],
        },
      },
    });

    clean.measures.newCode = {
      lines: 6,
      ncloc: 5,
      issues: clean.measures.overall.issues,
      ratings: { reliability: "A", security: "A", maintainability: "A" },
      technicalDebtMinutes: 0,
      debtRatio: 0,
      duplicatedLines: 0,
      duplicatedLinesDensity: 0,
      coverage: null,
    };

    this.analyses("docs-site", [clean]);
  }
}
