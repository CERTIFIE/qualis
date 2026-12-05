import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { analyze, checkDependencies, toSarif, validate, type DependencyOptions, type FetchLike } from "../src/index.js";
import { CLI_DIR, write, PACKAGE_LOCK, GITHUB_ADVISORIES, json, fakeFetch, failingFetch } from "./dependencies.helpers.js";

describe("analyze with dependencies", () => {
  it("raises vulnerability issues on the manifest lines, in the report and in SARIF", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-e2e-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);
      write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, dependencies: { cacheDir: null } }));
      process.env["NVD_API_KEY"] = "test";
      const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], fetch: fakeFetch() });

      expect(validate("report", report).errors).toEqual([]);
      const issues = report.issues.filter((i) => i.ruleId === "dependencies:vulnerable-dependency");

      expect(issues.map((i) => `${i.path}:${i.range.startLine}:${i.severity}`)).toEqual(["package-lock.json:12:major", "package-lock.json:12:major"]);
      expect(issues[0]!.tags).toContain("CVE-2020-8203");
      expect(report.measures.overall.issues.vulnerabilities).toBe(2);
      expect(report.measures.overall.ratings.security).not.toBe("A");
      expect(report.rules.some((r) => r.id === "dependencies:vulnerable-dependency")).toBe(true);
      expect(report.dependencies?.vulnerabilities).toHaveLength(2);
      const sarif = toSarif(report) as { runs: { results: { ruleId: string }[] }[] };

      expect(sarif.runs[0]!.results.filter((r) => r.ruleId === "dependencies:vulnerable-dependency")).toHaveLength(2);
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
      write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, dependencies: { enabled: false } }));
      const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], fetch: failingFetch });

      expect(report.dependencies).toBeUndefined();
      expect(report.diagnostics).toContainEqual({ level: "info", source: "dependencies", message: "Dependency vulnerability check disabled" });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("fails the default gate on a critical CVE on the default branch (no new code)", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-critical-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);
      write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, dependencies: { cacheDir: null, sources: ["github"] } }));
      const critical: FetchLike = async (url, init) =>
        new URL(url).host === "api.github.com" && new URL(url).searchParams.get("ecosystem") === "npm"
          ? json([{ ...GITHUB_ADVISORIES[1], severity: "critical" }])
          : fakeFetch()(url, init);
      const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], fetch: critical });

      expect(report.measures.overall.ratings.security).toBe("D");
      const condition = report.qualityGate.conditions.find((c) => c.metric === "securityRating" && c.scope === "overall")!;

      expect(condition).toMatchObject({ status: "failed", actual: "D", threshold: "C" });
      expect(report.qualityGate.status).toBe("failed");
      // Code scanning ranks the alert by its rule: the critical issue gets a rule variant with a critical score.
      const sarif = toSarif(report) as { runs: { tool: { driver: { rules: { id: string; properties: Record<string, unknown> }[] } }; results: { ruleId: string; properties: Record<string, unknown> }[] }[] };
      const result = sarif.runs[0]!.results.find((r) => r.ruleId.startsWith("dependencies:"))!;

      expect(result.ruleId).toBe("dependencies:vulnerable-dependency/critical");
      expect(result.properties["security-severity"]).toBe("9.0");
      expect(sarif.runs[0]!.tool.driver.rules.find((r) => r.id === result.ruleId)!.properties["security-severity"]).toBe("9.0");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not show a passing security condition when no source could check the dependencies", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "qualis-deps-unchecked-"));

    try {
      write(root, "src/index.ts", "export const x = 1;\n");
      write(root, "package-lock.json", PACKAGE_LOCK);
      write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], newCode: { reference: null }, dependencies: { cacheDir: null, timeoutSeconds: 1 } }));
      const report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], fetch: failingFetch });

      expect(report.measures.overall.uncheckedDependencies).toBe(2);
      const condition = report.qualityGate.conditions.find((c) => c.metric === "securityRating" && c.scope === "overall")!;

      expect(condition).toMatchObject({ status: "no-data", actual: "A", onNoData: "warn" });
      expect(condition.reason).toMatch(/^2 of 2 dependency version\(s\) were not checked/);
      expect(report.diagnostics.some((d) => d.source === "quality-gate" && d.message.includes("not checked"))).toBe(true);
      const strict = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], fetch: failingFetch, overrides: { onNoData: "fail" } });

      expect(strict.qualityGate.status).toBe("failed");
      expect(strict.qualityGate.conditions.find((c) => c.metric === "securityRating" && c.scope === "overall")!.status).toBe("failed");
      expect(validate("report", strict).errors).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("workspace members", () => {
  let repo: string;
  const options: DependencyOptions = { enabled: true, sources: [], offline: false, cacheDir: null, cacheHours: 24, timeoutSeconds: 5, exclude: [], ignore: [], privatePackages: "skip" };
  const desktopJson = JSON.stringify({ name: "desktop", dependencies: { "@g/core": "*", electron: "^30.0.0" }, devDependencies: { vitest: "^1.0.0" } }, null, 2);

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), "qualis-ws-"));
    mkdirSync(path.join(repo, ".git"));
    write(repo, "package.json", JSON.stringify({ name: "root", workspaces: ["packages/*"] }));
    write(repo, "packages/core/package.json", JSON.stringify({ name: "@g/core", dependencies: { lodash: "^4.17.0" } }));
    write(repo, "packages/desktop/package.json", desktopJson);
    write(repo, "packages/website/package.json", JSON.stringify({ name: "website", dependencies: { react: "^18.0.0" } }));
    write(repo, "packages/desktop/src/main.ts", "export const x = 1;\n");
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("reads a member's packages from the npm lockfile of the workspace root", async () => {
    write(
      repo,
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { name: "root", workspaces: ["packages/*"] },
          "packages/core": { name: "@g/core", dependencies: { lodash: "^4.17.0" } },
          "packages/desktop": { name: "desktop", dependencies: { "@g/core": "*", electron: "^30.0.0" }, devDependencies: { vitest: "^1.0.0" } },
          "packages/website": { name: "website", dependencies: { react: "^18.0.0" } },
          "node_modules/@g/core": { resolved: "packages/core", link: true },
          "node_modules/lodash": { version: "4.17.15" },
          "node_modules/electron": { version: "30.0.0", dependencies: { got: "^11.0.0" } },
          "node_modules/got": { version: "11.8.0" },
          "packages/desktop/node_modules/got": { version: "11.8.6" },
          "node_modules/vitest": { version: "1.0.0", dev: true },
          "node_modules/react": { version: "18.2.0" },
        },
      }),
    );
    const result = await checkDependencies({ baseDir: path.join(repo, "packages/desktop"), exclude: [], options, fetch: failingFetch });

    expect(result.report.manifests).toEqual([{ path: "package.json", ecosystem: "npm", kind: "workspace lockfile ../../package-lock.json", packages: 4 }]);
    expect(result.notes.some((n) => n.message.includes("has no lockfile"))).toBe(false);
    const { scanManifests } = await import("../src/index.js");
    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);
    const pkgs = scan.manifests[0]!.packages.map((p) => `${p.name}@${p.version}:${p.direct ? "direct" : "transitive"}:${p.dev ? "dev" : "prod"}:${p.line}`).sort();

    // electron is hoisted, so its got comes from node_modules/got, not from the copy nested in packages/desktop.
    expect(pkgs).toEqual(["electron@30.0.0:direct:prod:5", "got@11.8.0:transitive:prod:5", "lodash@4.17.15:transitive:prod:4", "vitest@1.0.0:direct:dev:8"]);
  });

  it("reads a member's packages from a pnpm workspace lockfile", async () => {
    rmSync(path.join(repo, "package.json"));
    write(repo, "pnpm-workspace.yaml", "packages:\n  - packages/*\n");
    write(
      repo,
      "pnpm-lock.yaml",
      [
        "lockfileVersion: '9.0'",
        "",
        "importers:",
        "",
        "  .: {}",
        "",
        "  packages/core:",
        "    dependencies:",
        "      lodash:",
        "        specifier: ^4.17.0",
        "        version: 4.17.15",
        "",
        "  packages/desktop:",
        "    dependencies:",
        "      '@g/core':",
        "        specifier: workspace:*",
        "        version: link:../core",
        "      electron:",
        "        specifier: ^30.0.0",
        "        version: 30.0.0",
        "    devDependencies:",
        "      vitest:",
        "        specifier: ^1.0.0",
        "        version: 1.0.0(@types/node@20.0.0)",
        "",
        "  packages/website:",
        "    dependencies:",
        "      react:",
        "        specifier: ^18.0.0",
        "        version: 18.2.0",
        "",
        "packages:",
        "",
        "  electron@30.0.0:",
        "    resolution: {integrity: sha512-a}",
        "",
        "snapshots:",
        "",
        "  electron@30.0.0:",
        "    dependencies:",
        "      got: 11.8.0",
        "",
        "  got@11.8.0: {}",
        "",
        "  lodash@4.17.15: {}",
        "",
        "  react@18.2.0: {}",
        "",
        "  vitest@1.0.0(@types/node@20.0.0): {}",
        "",
      ].join("\n"),
    );
    const { scanManifests } = await import("../src/index.js");
    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests.map((m) => m.kind)).toEqual(["workspace lockfile ../../pnpm-lock.yaml"]);
    expect(scan.manifests[0]!.packages.map((p) => `${p.name}@${p.version}:${p.direct ? "direct" : "transitive"}:${p.dev ? "dev" : "prod"}`).sort()).toEqual([
      "electron@30.0.0:direct:prod",
      "got@11.8.0:transitive:prod",
      "lodash@4.17.15:transitive:prod",
      "vitest@1.0.0:direct:dev",
    ]);
  });

  it("reads a member's packages from a yarn workspace lockfile", async () => {
    write(
      repo,
      "yarn.lock",
      '# yarn lockfile v1\n\nelectron@^30.0.0:\n  version "30.0.0"\n  dependencies:\n    got "^11.0.0"\n\ngot@^11.0.0:\n  version "11.8.0"\n\nreact@^18.0.0:\n  version "18.2.0"\n\nvitest@^1.0.0:\n  version "1.0.0"\n',
    );
    const { scanManifests } = await import("../src/index.js");
    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests[0]!.packages.map((p) => `${p.name}@${p.version}`).sort()).toEqual(["electron@30.0.0", "got@11.8.0", "vitest@1.0.0"]);
  });

  it("never sends a member's private-registry packages", async () => {
    write(repo, ".npmrc", "@acme:registry=https://npm.acme.example/\n");
    write(repo, "packages/desktop/package.json", JSON.stringify({ name: "desktop", dependencies: { "@acme/secret": "^1.0.0", internal: "^2.0.0", electron: "^30.0.0" } }));
    write(
      repo,
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { name: "root", workspaces: ["packages/*"] },
          "packages/desktop": { name: "desktop", dependencies: { "@acme/secret": "^1.0.0", internal: "^2.0.0", electron: "^30.0.0" } },
          "node_modules/@acme/secret": { version: "1.0.0" },
          "node_modules/internal": { version: "2.0.0", resolved: "https://nexus.corp.example/repository/npm/internal/-/internal-2.0.0.tgz" },
          "node_modules/electron": { version: "30.0.0", resolved: "https://registry.npmjs.org/electron/-/electron-30.0.0.tgz" },
        },
      }),
    );
    const { scanManifests } = await import("../src/index.js");
    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests[0]!.packages.map((p) => `${p.name}:${p.registry ?? "public"}`).sort()).toEqual(["@acme/secret:npm.acme.example", "electron:public", "internal:nexus.corp.example"]);
    const calls: string[] = [];

    await checkDependencies({ baseDir: path.join(repo, "packages/desktop"), exclude: [], options: { ...options, sources: ["github"] }, fetch: fakeFetch([], calls), env: {} });
    expect(calls.length).toBeGreaterThan(0);
    expect(decodeURIComponent(calls.join(" "))).toContain("electron@30.0.0");
    expect(decodeURIComponent(calls.join(" "))).not.toMatch(/acme|internal/);
  });

  it("says so when the workspace lockfile does not list the member", async () => {
    write(repo, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": { name: "root" } } }));
    const result = await checkDependencies({ baseDir: path.join(repo, "packages/desktop"), exclude: [], options, fetch: failingFetch });

    expect(result.report.manifests).toEqual([]);
    expect(result.notes.some((n) => n.level === "warning" && n.message.includes("does not list this folder (packages/desktop) as a workspace member"))).toBe(true);
  });

  it("never climbs above the git work tree", async () => {
    const inner = path.join(repo, "nested");

    mkdirSync(path.join(inner, ".git"), { recursive: true });
    write(repo, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "nested/app": { dependencies: { lodash: "^4" } }, "node_modules/lodash": { version: "4.17.15" } } }));
    write(inner, "app/package.json", JSON.stringify({ dependencies: { lodash: "^4" } }));
    const result = await checkDependencies({ baseDir: path.join(inner, "app"), exclude: [], options, fetch: failingFetch });

    expect(result.report.manifests).toEqual([]);
    expect(result.notes.some((n) => n.level === "warning" && n.message.startsWith("package.json declares 1 dependencies but has no lockfile"))).toBe(true);
  });
});
