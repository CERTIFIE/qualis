import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  ProjectDetector,
  Analyzer,
  ConfigResolver,
  SolutionConfig,
  WorkspacePatterns,
  SolutionLayout,
  SolutionIndexFile,
  SchemaValidator,
} from "../src/index.js";
import { gitPath } from "./git-path.js";

const detectProjects = ProjectDetector.detect.bind(ProjectDetector);
const hasSeveralProjects = ProjectDetector.hasSeveralProjects.bind(ProjectDetector);
const parsePnpmWorkspace = WorkspacePatterns.parsePnpm.bind(WorkspacePatterns);
const planLayout = SolutionLayout.plan.bind(SolutionLayout);
const projectPatterns = SolutionLayout.projectPatterns.bind(SolutionLayout);
const readSolutionIndex = SolutionIndexFile.read.bind(SolutionIndexFile);
const writeSolutionIndex = SolutionIndexFile.write.bind(SolutionIndexFile);

const loadConfig = ConfigResolver.load.bind(ConfigResolver);
const matchesProjects = SolutionConfig.matchesProjects.bind(SolutionConfig);
const mergeConfig = SolutionConfig.merge.bind(SolutionConfig);

const analyze = Analyzer.analyze.bind(Analyzer);

const validate = SchemaValidator.validate.bind(SchemaValidator);

const roots: string[] = [];

afterAll(() => {
  for (const r of roots) {
    rmSync(r, { recursive: true, force: true });
  }
});

function tree(files: Record<string, string | object>, git = true): string {
  const root = mkdtempSync(path.join(tmpdir(), "qualis-projects-"));

  roots.push(root);

  for (const [file, content] of Object.entries(files)) {
    const full = path.join(root, file);

    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));
  }

  if (git) {
    execFileSync(gitPath(), ["init", "-q"], { cwd: root });
  }

  return root;
}

const pkg = (name: string) => ({ name });

describe("project detection", () => {
  it("reads pnpm-workspace.yaml", () => {
    expect(
      parsePnpmWorkspace("packages:\n  - 'packages/*'\n  - \"apps/*\" # apps\n  - '!**/test/**'\ncatalog:\n  x: 1\n"),
    ).toEqual(["packages/*", "apps/*", "!**/test/**"]);

    expect(parsePnpmWorkspace("packages: [packages/*, tools]\n")).toEqual(["packages/*", "tools"]);
  });

  it("takes the workspace packages of an npm workspaces monorepo, not the test fixtures", async () => {
    const root = tree({
      "package.json": { name: "gitcat", workspaces: ["packages/*"] },
      "packages/core/package.json": pkg("@gitcat/core"),
      "packages/core/test/fixtures/app/package.json": pkg("fixture"),
      "packages/desktop/package.json": pkg("@gitcat/desktop"),
      "packages/website/package.json": pkg("@gitcat/website"),
      "packages/notes/README.md": "not a package",
      "node_modules/dep/package.json": pkg("dep"),
    });
    const detection = await detectProjects(root);

    expect(detection.candidates.map((c) => [c.path, c.name, c.markers[0]])).toEqual([
      ["packages/core", "@gitcat/core", "workspace"],
      ["packages/desktop", "@gitcat/desktop", "workspace"],
      ["packages/website", "@gitcat/website", "workspace"],
    ]);

    expect(detection.workspaces).toEqual(["packages/*"]);
    expect(detection.defaultName).toBe("gitcat");
    expect(hasSeveralProjects(detection)).toBe(true);

    expect(projectPatterns(detection, ["packages/core", "packages/desktop", "packages/website"])).toEqual([
      "packages/*",
    ]);

    expect(projectPatterns(detection, ["packages/core"])).toEqual(["packages/core"]);
  });

  it("counts each .csproj, lists test projects without selecting them, and keeps nested folders in their parent", async () => {
    const root = tree({
      "Shop.sln": "",
      "src/Shop.Api/Shop.Api.csproj": "<Project/>",
      "src/Shop.Worker/Shop.Worker.csproj": "<Project/>",
      "tests/Shop.Worker.Tests/Shop.Worker.Tests.csproj": "<Project/>",
      "src/Shop.Checks/Shop.Checks.csproj":
        "<Project><PropertyGroup><IsTestProject>true</IsTestProject></PropertyGroup></Project>",
      "web/package.json": pkg("@shop/web"),
      "web/tools/package.json": pkg("@shop/web-tools"),
      "legacy/qualis.config.json": {},
      "nameless/package.json": {},
    });
    const detection = await detectProjects(root);

    expect(detection.candidates.map((c) => `${c.path}${c.test ? " (test)" : ""}`)).toEqual([
      "legacy",
      "src/Shop.Api",
      "src/Shop.Checks (test)",
      "src/Shop.Worker",
      "tests/Shop.Worker.Tests (test)",
      "web",
    ]);

    expect(detection.defaultName).toBe("Shop");
  });

  it("does not ask for a single project", async () => {
    const root = tree({ "package.json": pkg("app"), "src/index.ts": "", "tools/package.json": pkg("tools") });

    expect(hasSeveralProjects(await detectProjects(root))).toBe(false);
    expect(await planLayout(root, {})).toEqual({ kind: "project", source: "single project" });
  });

  it("finds sub-folders already analysed on their own (.qualis/report.json)", async () => {
    const root = tree({
      "a/src/x.ts": "",
      "a/.qualis/report.json": "{}",
      "b/src/y.ts": "",
      "b/.qualis/report.json": "{}",
      ".gitignore": ".qualis/\n",
    });

    expect((await detectProjects(root)).candidates.map((c) => c.path)).toEqual(["a", "b"]);
  });
});

describe("layout", () => {
  const files = {
    "package.json": { name: "shop", workspaces: ["packages/*", "apps/*"] },
    "packages/core/package.json": pkg("@shop/core"),
    "packages/api/package.json": pkg("@shop/api"),
    "apps/web/package.json": pkg("@shop/web"),
  };

  it("asks when nothing decides, follows the configuration, and lets the command line win", async () => {
    const root = tree(files);

    expect((await planLayout(root, {})).kind).toBe("ask");
    expect(await planLayout(root, { layout: "project" })).toEqual({ kind: "project", source: "configuration" });
    const solution = await planLayout(root, { solution: { name: "Shop suite", projects: ["packages/*"] } });

    expect(solution.kind === "solution" && [solution.name, solution.members.map((m) => [m.path, m.name])]).toEqual([
      "Shop suite",
      [
        ["packages/api", "@shop/api"],
        ["packages/core", "@shop/core"],
      ],
    ]);

    const all = await planLayout(root, { layout: "solution" });

    expect(all.kind === "solution" && all.members.map((m) => m.path)).toEqual([
      "apps/web",
      "packages/api",
      "packages/core",
    ]);

    expect((await planLayout(root, { layout: "solution" }, { as: "project" })).kind).toBe("project");
    const cli = await planLayout(root, { layout: "project" }, { projects: ["packages/*", "!packages/api"] });

    expect(cli.kind === "solution" && cli.members.map((m) => m.path)).toEqual(["packages/core"]);
    await expect(planLayout(root, {}, { projects: ["nothing/*"] })).rejects.toThrow(/No project matches/);
    await expect(planLayout(root, {}, { projects: ["missing"] })).rejects.toThrow(/is not a folder/);
  });

  it("refuses a project with members, a solution without any, and keeps a member without a manifest", async () => {
    const root = tree({ ...files, "docs/readme.md": "docs" });
    const empty = tree({ "readme.md": "nothing" });

    await expect(planLayout(root, {}, { as: "project", projects: ["packages/*"] })).rejects.toThrow(
      "--projects needs --as solution (or no --as)",
    );

    await expect(planLayout(empty, {}, { as: "solution" })).rejects.toThrow(/No project found in .* as a solution/);
    expect(await planLayout(empty, {})).toEqual({ kind: "project", source: "single project" });

    const plan = await planLayout(root, {}, { projects: ["docs"] });

    expect(plan.kind === "solution" && [plan.name, plan.source, plan.patterns, plan.members]).toEqual([
      "shop",
      "command line",
      ["docs"],
      [{ path: "docs", absolutePath: path.join(root, "docs"), name: "docs" }],
    ]);
  });

  it("matches project patterns", () => {
    expect(matchesProjects("packages/core", ["./packages/*/"])).toBe(true);
    expect(matchesProjects("packages/core", ["packages/*", "!packages/core"])).toBe(false);
    expect(matchesProjects("apps/web", ["packages/*"])).toBe(false);
  });
});

describe("member configuration", () => {
  it("merges the root's configuration with the member's own", () => {
    const merged = mergeConfig(
      {
        dir: "/repo",
        file: "/repo/qualis.config.json",
        config: {
          project: { name: "Root" },
          solution: { name: "S" },
          exclude: ["**/gen/**"],
          plugins: ["@qualis/plugin-typescript", "./tools/plugin.mjs", { command: "node", args: ["x.mjs"] }],
          rules: { "ts:a": "off", "ts:b": "major" },
          coverage: { reports: ["coverage/lcov.info"], missingFiles: "ignore" },
          qualityGate: { name: "Root gate", conditions: [{ metric: "bugs", operator: "gt", threshold: 0 }] },
        },
      },
      {
        rules: { "ts:b": "off", "ts:c": "on" },
        coverage: { reports: ["out/lcov.info"] },
        exclude: [],
        qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] },
      },
    );

    expect(merged.project).toBeUndefined();
    expect(merged.solution).toBeUndefined();
    expect(merged.exclude).toEqual([]);
    expect(merged.rules).toEqual({ "ts:a": "off", "ts:b": "off", "ts:c": "on" });
    expect(merged.coverage).toEqual({ reports: ["out/lcov.info"], missingFiles: "ignore" });
    expect(merged.qualityGate).toEqual({ conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] });

    expect(merged.plugins).toEqual([
      "@qualis/plugin-typescript",
      path.resolve("/repo", "tools/plugin.mjs"),
      { command: "node", args: ["x.mjs"], cwd: path.resolve("/repo") },
    ]);

    expect(mergeConfig({ dir: "/repo", file: null, config: { rules: { x: "off" } } }, { extends: false })).toEqual({
      extends: false,
    });
  });

  it("inherits the solution root's configuration when a member is analysed on its own", () => {
    const root = tree({
      "qualis.config.json": {
        project: { name: "Root" },
        solution: { projects: ["packages/*"] },
        coverage: { reports: ["coverage/lcov.info"] },
      },
      "packages/core/package.json": pkg("@gitcat/core"),
      "packages/own/package.json": pkg("@gitcat/own"),
      "packages/own/qualis.config.json": { extends: false },
      "tools/x/package.json": pkg("x"),
    });
    const core = loadConfig(path.join(root, "packages/core"));

    expect(core.project).toEqual({ key: "gitcat-core", name: "@gitcat/core" });
    expect(core.coverageReports).toEqual(["coverage/lcov.info"]);
    expect(core.inheritedFrom).toBe(path.join(root, "qualis.config.json"));
    expect(loadConfig(path.join(root, "packages/own")).coverageReports).toEqual([]);
    expect(loadConfig(path.join(root, "tools/x")).inheritedFrom).toBeNull();
    expect(loadConfig(path.join(root, "packages/core"), undefined, { parent: null }).project.name).toBe("core");
  });
});

describe("an inherited configuration", () => {
  it("is named in the report of a member analysed on its own", async () => {
    const root = tree({
      "qualis.config.json": { solution: { projects: ["packages/*"] }, newCode: { reference: null } },
      "packages/core/package.json": pkg("@gitcat/core"),
      "packages/core/src/a.ts": "export const a = 1;\n",
    });
    const report = await analyze({ baseDir: path.join(root, "packages/core") });
    const notes = report.diagnostics.filter((d) => d.source === "config").map((d) => d.message);

    expect(notes).toEqual([
      `The configuration ${path.join(root, "qualis.config.json")} applies too: this folder is a member of its solution ("extends": false in this folder's configuration to ignore it)`,
    ]);
  }, 60_000);
});

describe("solution index", () => {
  it("is written in the root's output folder and matches its schema", async () => {
    const root = tree({}, false);

    await writeSolutionIndex(root, ".qualis", {
      name: "Shop",
      members: [
        { path: "packages/core", key: "shop-core", name: "@shop/core", report: "packages/core/.qualis/report.json" },
      ],
    });

    const index = readSolutionIndex(root);

    expect(index?.name).toBe("Shop");
    expect(validate("solution", index).errors).toEqual([]);

    expect(validate("config", { layout: "solution", solution: { name: "S", projects: ["packages/*"] } }).valid).toBe(
      true,
    );

    expect(validate("config", { layout: "workspace" }).valid).toBe(false);
  });
});
