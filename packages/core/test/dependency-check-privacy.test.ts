import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DependencyChecker,
  ManifestScanner,
  type DependencyOptions,
  UnsafeText,
  type FetchLike,
} from "../src/index.js";
import {
  write,
  PACKAGE_LOCK,
  CSPROJ,
  GITHUB_ADVISORIES,
  json,
  testClock,
  fakeFetch,
  failingFetch,
} from "./dependency-test-kit.js";

const hasUnsafeCharacters = UnsafeText.hasUnsafeCharacters.bind(UnsafeText);
const checkDependencies = DependencyChecker.check.bind(DependencyChecker);
const DEFAULT_SKIPPED_MANIFEST_PATHS = ManifestScanner.DEFAULT_SKIPPED_PATHS;

let root: string;
let cacheDir: string;
const options = (over: Partial<DependencyOptions> = {}): DependencyOptions => ({
  enabled: true,
  sources: ["osv", "github", "nvd"],
  offline: false,
  cacheDir,
  cacheHours: 24,
  timeoutSeconds: 20,
  exclude: [],
  ignore: [],
  privatePackages: "skip",
  skipPaths: DEFAULT_SKIPPED_MANIFEST_PATHS,
  ...over,
});
const env = { NVD_API_KEY: "test" };

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-deps-"));
  cacheDir = path.join(root, ".cache");
  write(root, "package-lock.json", PACKAGE_LOCK);
  write(root, "src/App/App.csproj", CSPROJ);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("checkDependencies (4 of 5)", () => {
  it("sends the GitHub token only to the API's own origin, and goes on without a token GitHub rejects", async () => {
    const seen: { url: string; auth: string | undefined }[] = [];
    let first = true;
    const fetch: FetchLike = async (url, init) => {
      const auth = init?.headers?.["authorization"];

      seen.push({ url, auth });

      if (new URL(url).host !== "api.github.com") {
        return fakeFetch()(url, init);
      }

      if (auth) {
        return json({ message: "Bad credentials" }, 401);
      }

      if (first) {
        first = false;

        return json([], 200, { link: '<https://attacker.example/steal?page=2>; rel="next"' });
      }

      return json([]);
    };
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ cacheDir: null, sources: ["github"] }),
      fetch,
      env: { GITHUB_TOKEN: "ghp_secret" },
    });

    expect(seen.some((s) => s.url.includes("attacker.example"))).toBe(false);
    expect(seen.filter((s) => s.auth)).toHaveLength(1);
    expect(result.report.sources.find((s) => s.id === "github")).toMatchObject({ status: "ok", authenticated: false });
    expect(result.notes.some((n) => n.level === "warning" && n.message.includes("rejected with HTTP 401"))).toBe(true);
  });

  it("keeps advisory text plain and links on https", async () => {
    const forged: FetchLike = async (url, init) => {
      if (new URL(url).host === "api.github.com") {
        return json([
          {
            ...GITHUB_ADVISORIES[0],
            summary: "Evil\x1b[2K\rclean",
            references: ["javascript:alert(1)", "https://ok.example/a"],
          },
        ]);
      }

      return fakeFetch()(url, init);
    };
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ cacheDir: null }),
      fetch: forged,
      clock: testClock(),
      env,
    });
    const v = result.report.vulnerabilities.find((x) => x.id === "CVE-2020-8203")!;

    expect(hasUnsafeCharacters(v.summary)).toBe(false);
    expect(v.references.every((r) => r.startsWith("https://"))).toBe(true);
    expect(result.issues.some((i) => hasUnsafeCharacters(i.message))).toBe(false);
  });

  it("does not read a manifest linked outside the project", async () => {
    const outside = mkdtempSync(path.join(tmpdir(), "qualis-outside-"));

    try {
      write(outside, "secret.json", '{"lockfileVersion":3,"packages":{"node_modules/x":{"version":"1.0.0"}}}');
      rmSync(path.join(root, "package-lock.json"));
      symlinkSync(path.join(outside, "secret.json"), path.join(root, "package-lock.json"));
      const result = await checkDependencies({
        baseDir: root,
        exclude: [],
        options: options({ sources: [] }),
        fetch: failingFetch,
        clock: testClock(),
        env,
      });

      expect(result.report.manifests.map((m) => m.path)).toEqual(["src/App/App.csproj"]);

      expect(
        result.notes.some(
          (n) =>
            n.level === "warning" &&
            n.message.startsWith("package-lock.json is a symbolic link to a path outside the project"),
        ),
      ).toBe(true);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe("checkDependencies (5 of 5)", () => {
  it("leaves out the lockfiles of test fixtures, examples and docs, and lists them", async () => {
    write(root, "test/fixtures/old/package-lock.json", PACKAGE_LOCK);
    write(root, "docs/example/yarn.lock", 'lodash@^4.17.0:\n  version "4.17.15"\n');
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ sources: [] }),
      fetch: failingFetch,
      clock: testClock(),
      env,
    });

    expect(result.report.manifests.map((m) => m.path)).toEqual(["package-lock.json", "src/App/App.csproj"]);

    expect(
      result.notes.some(
        (n) =>
          n.message.startsWith("2 manifest(s) in test, fixture, example or documentation folders") &&
          n.message.includes("docs/example/yarn.lock"),
      ),
    ).toBe(true);

    const all = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ sources: [], skipPaths: [] }),
      fetch: failingFetch,
      clock: testClock(),
      env,
    });

    expect(all.report.manifests).toHaveLength(4);
  });

  it("reports a nested package.json that the root lockfile does not lock", async () => {
    write(root, "nolock/package.json", JSON.stringify({ dependencies: { lodash: "^4.17.0" } }));
    write(root, "packages/app/package.json", JSON.stringify({ dependencies: { lodash: "^4.17.0" } }));
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ sources: [] }),
      fetch: failingFetch,
      clock: testClock(),
      env,
    });
    const warned = result.notes.filter((n) => n.message.includes("has no lockfile")).map((n) => n.path);

    expect(warned).toEqual(["nolock/package.json"]);
  });

  it("reports a package.json without lockfile", async () => {
    rmSync(path.join(root, "package-lock.json"));
    write(root, "web/package.json", JSON.stringify({ dependencies: { react: "^18.0.0" } }));
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({ sources: [] }),
      fetch: failingFetch,
      clock: testClock(),
      env,
    });

    expect(
      result.notes.some(
        (n) =>
          n.level === "warning" && n.message.startsWith("web/package.json declares 1 dependencies but has no lockfile"),
      ),
    ).toBe(true);

    expect(result.report.sources.map((s) => s.status)).toEqual(["disabled", "disabled", "disabled"]);
  });
});
