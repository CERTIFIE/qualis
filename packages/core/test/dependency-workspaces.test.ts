import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DependencyChecker, ManifestScanner, type DependencyOptions } from "../src/index.js";
import { YarnWorkspaceLock } from "../src/dependencies/workspace/yarn-workspace-lock.js";
import { write, testClock, fakeFetch, failingFetch } from "./dependency-test-kit.js";

const checkDependencies = DependencyChecker.check.bind(DependencyChecker);
const scanManifests = ManifestScanner.scan.bind(ManifestScanner);

let repo: string;
const options: DependencyOptions = {
  enabled: true,
  sources: [],
  offline: false,
  cacheDir: null,
  cacheHours: 24,
  timeoutSeconds: 5,
  exclude: [],
  ignore: [],
  privatePackages: "skip",
};
const desktopJson = JSON.stringify(
  { name: "desktop", dependencies: { "@g/core": "*", electron: "^30.0.0" }, devDependencies: { vitest: "^1.0.0" } },
  null,
  2,
);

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

describe("workspace members (1 of 4)", () => {
  it("reads a member's packages from the npm lockfile of the workspace root", async () => {
    write(
      repo,
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { name: "root", workspaces: ["packages/*"] },
          "packages/core": { name: "@g/core", dependencies: { lodash: "^4.17.0" } },
          "packages/desktop": {
            name: "desktop",
            dependencies: { "@g/core": "*", electron: "^30.0.0" },
            devDependencies: { vitest: "^1.0.0" },
          },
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

    const result = await checkDependencies({
      baseDir: path.join(repo, "packages/desktop"),
      exclude: [],
      options,
      fetch: failingFetch,
      clock: testClock(),
    });

    expect(result.report.manifests).toEqual([
      { path: "package.json", ecosystem: "npm", kind: "workspace lockfile ../../package-lock.json", packages: 4 },
    ]);

    expect(result.notes.some((n) => n.message.includes("has no lockfile"))).toBe(false);
    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);
    const pkgs = scan.manifests[0].packages
      .map((p) => `${p.name}@${p.version}:${p.direct ? "direct" : "transitive"}:${p.dev ? "dev" : "prod"}:${p.line}`)
      .sort();

    // electron is hoisted, so its got comes from node_modules/got, not from the copy nested in packages/desktop.
    expect(pkgs).toEqual([
      "electron@30.0.0:direct:prod:5",
      "got@11.8.0:transitive:prod:5",
      "lodash@4.17.15:transitive:prod:4",
      "vitest@1.0.0:direct:dev:8",
    ]);
  });
});

describe("workspace members (2 of 4)", () => {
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

    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests.map((m) => m.kind)).toEqual(["workspace lockfile ../../pnpm-lock.yaml"]);

    expect(
      scan.manifests[0].packages
        .map((p) => `${p.name}@${p.version}:${p.direct ? "direct" : "transitive"}:${p.dev ? "dev" : "prod"}`)
        .sort(),
    ).toEqual([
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

    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests[0].packages.map((p) => `${p.name}@${p.version}`).sort()).toEqual([
      "electron@30.0.0",
      "got@11.8.0",
      "vitest@1.0.0",
    ]);
  });

  it("names the package a yarn alias stands for", () => {
    const text = '"old@npm:lodash@^4.0.0":\n  version "4.17.15"\n';

    expect(YarnWorkspaceLock.members(text, { dependencies: { old: "npm:lodash@^4.0.0" } })).toMatchObject([
      { name: "lodash", version: "4.17.15" },
    ]);
  });
});

describe("workspace members (3 of 4)", () => {
  it("never sends a member's private-registry packages", async () => {
    write(repo, ".npmrc", "@acme:registry=https://npm.acme.example/\n");

    write(
      repo,
      "packages/desktop/package.json",
      JSON.stringify({
        name: "desktop",
        dependencies: { "@acme/secret": "^1.0.0", internal: "^2.0.0", electron: "^30.0.0" },
      }),
    );

    write(
      repo,
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": { name: "root", workspaces: ["packages/*"] },
          "packages/desktop": {
            name: "desktop",
            dependencies: { "@acme/secret": "^1.0.0", internal: "^2.0.0", electron: "^30.0.0" },
          },
          "node_modules/@acme/secret": { version: "1.0.0" },
          "node_modules/internal": {
            version: "2.0.0",
            resolved: "https://nexus.corp.example/repository/npm/internal/-/internal-2.0.0.tgz",
          },
          "node_modules/electron": {
            version: "30.0.0",
            resolved: "https://registry.npmjs.org/electron/-/electron-30.0.0.tgz",
          },
        },
      }),
    );

    const scan = await scanManifests(path.join(repo, "packages/desktop"), []);

    expect(scan.manifests[0].packages.map((p) => `${p.name}:${p.registry ?? "public"}`).sort()).toEqual([
      "@acme/secret:npm.acme.example",
      "electron:public",
      "internal:nexus.corp.example",
    ]);

    const calls: string[] = [];

    await checkDependencies({
      baseDir: path.join(repo, "packages/desktop"),
      exclude: [],
      options: { ...options, sources: ["github"] },
      fetch: fakeFetch([], calls),
      clock: testClock(),
      env: {},
    });

    expect(calls.length).toBeGreaterThan(0);
    expect(decodeURIComponent(calls.join(" "))).toContain("electron@30.0.0");
    expect(decodeURIComponent(calls.join(" "))).not.toMatch(/acme|internal/);
  });

  it("says so when the workspace lockfile does not list the member", async () => {
    write(repo, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": { name: "root" } } }));
    const result = await checkDependencies({
      baseDir: path.join(repo, "packages/desktop"),
      exclude: [],
      options,
      fetch: failingFetch,
      clock: testClock(),
    });

    expect(result.report.manifests).toEqual([]);

    expect(
      result.notes.some(
        (n) =>
          n.level === "warning" &&
          n.message.includes("does not list this folder (packages/desktop) as a workspace member"),
      ),
    ).toBe(true);
  });
});

describe("workspace members (4 of 4)", () => {
  it("never climbs above the git work tree", async () => {
    const inner = path.join(repo, "nested");

    mkdirSync(path.join(inner, ".git"), { recursive: true });

    write(
      repo,
      "package-lock.json",
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "": {},
          "nested/app": { dependencies: { lodash: "^4" } },
          "node_modules/lodash": { version: "4.17.15" },
        },
      }),
    );

    write(inner, "app/package.json", JSON.stringify({ dependencies: { lodash: "^4" } }));
    const result = await checkDependencies({
      baseDir: path.join(inner, "app"),
      exclude: [],
      options,
      fetch: failingFetch,
      clock: testClock(),
    });

    expect(result.report.manifests).toEqual([]);

    expect(
      result.notes.some(
        (n) =>
          n.level === "warning" && n.message.startsWith("package.json declares 1 dependencies but has no lockfile"),
      ),
    ).toBe(true);
  });
});
