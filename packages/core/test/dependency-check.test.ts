import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDependencies, DEFAULT_SKIPPED_MANIFEST_PATHS, type DependencyOptions, type FetchLike } from "../src/index.js";
import { write, PACKAGE_LOCK, CSPROJ, GITHUB_ADVISORIES, json, fakeFetch, failingFetch } from "./dependencies.helpers.js";

describe("checkDependencies", () => {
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

  it("merges the sources by alias and names the fixed version", async () => {
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options(), fetch: fakeFetch(), env });

    expect(result.report.sources.map((s) => `${s.id}:${s.status}:${s.checked}/${s.total}`)).toEqual(["osv:ok:3/3", "github:ok:3/3", "nvd:ok:3/3"]);
    const byId = new Map(result.report.vulnerabilities.map((v) => [v.id, v]));

    expect([...byId.keys()].sort()).toEqual(["CVE-2020-8203", "CVE-2021-23337", "CVE-2024-21907"]);
    expect(byId.get("CVE-2020-8203")).toMatchObject({
      aliases: ["CVE-2020-8203", "GHSA-p6mc-m468-83gw"],
      package: "lodash",
      version: "4.17.15",
      severity: "high",
      fixedVersion: "4.17.19",
      sources: ["osv", "github", "nvd"],
      cvss: { score: 7.4, source: "nvd" },
      direct: true,
      locations: [{ path: "package-lock.json", line: 12 }],
    });
    expect(byId.get("CVE-2021-23337")).toMatchObject({ sources: ["github", "nvd"], fixedVersion: "4.17.21", cwes: ["CWE-94"] });
    expect(byId.get("CVE-2024-21907")).toMatchObject({ package: "Newtonsoft.Json", sources: ["osv", "nvd"], fixedVersion: "13.0.1", locations: [{ path: "src/App/App.csproj", line: 3 }] });
    expect(result.issues).toHaveLength(3);
    expect(result.issues.find((i) => i.vulnerability.id === "CVE-2021-23337")!.message).toBe(
      "lodash 4.17.15 (direct dependency) has a known high-severity vulnerability: CVE-2021-23337 (GHSA-35jh-r3h4-6jhm) – Command Injection in lodash. Upgrade to 4.17.21 or later.",
    );
    // The version range of the .NET project is reported, not skipped silently.
    expect(result.notes.some((n) => n.level === "warning" && n.message.includes("Serilog [3.0,4.0)"))).toBe(true);
  });

  it("warns when a source cannot be reached and keeps the others", async () => {
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheDir: null }), fetch: fakeFetch(["api.github.com"]), env });
    const github = result.report.sources.find((s) => s.id === "github")!;

    expect(github).toMatchObject({ status: "failed", checked: 0, total: 3 });
    expect(github.message).toContain("HTTP 400");
    expect(result.notes.some((n) => n.level === "warning" && n.message.startsWith("GitHub Advisory Database: no packages checked"))).toBe(true);
    // OSV still finds what it knows.
    expect(result.report.vulnerabilities.map((v) => v.id).sort()).toEqual(["CVE-2020-8203", "CVE-2024-21907"]);
  });

  it("works offline from the cache, and says so when the cache is empty", async () => {
    await checkDependencies({ baseDir: root, exclude: [], options: options(), fetch: fakeFetch(), env });
    const calls: string[] = [];
    const cached = await checkDependencies({ baseDir: root, exclude: [], options: options({ offline: true }), fetch: fakeFetch([], calls), env });

    expect(calls).toEqual([]);
    expect(cached.report.sources.map((s) => `${s.id}:${s.status}:${s.fromCache}`)).toEqual(["osv:ok:3", "github:ok:3", "nvd:ok:3"]);
    expect(cached.report.vulnerabilities).toHaveLength(3);

    const empty = await checkDependencies({ baseDir: root, exclude: [], options: options({ offline: true, cacheDir: path.join(root, "none") }), fetch: failingFetch, env });

    expect(empty.report.sources.map((s) => s.status)).toEqual(["failed", "failed", "ok"]);
    expect(empty.notes.filter((n) => n.level === "warning").map((n) => n.message)).toContain(
      "3 package version(s) were not checked by any source: lodash@4.17.15, express@4.21.2, Newtonsoft.Json@12.0.1",
    );
  });

  it("uses stale cached answers when a source is down, with a warning", async () => {
    await checkDependencies({ baseDir: root, exclude: [], options: options(), fetch: fakeFetch(), env });
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheHours: 0, timeoutSeconds: 4 }), fetch: failingFetch, env });

    expect(result.report.vulnerabilities).toHaveLength(3);
    const osv = result.report.sources.find((s) => s.id === "osv")!;

    expect(osv.staleSince).toBeDefined();
    expect(result.notes.some((n) => n.level === "warning" && n.message.startsWith("OSV.dev: could not be reached, cached answers"))).toBe(true);
  }, 20_000);

  it("lists accepted vulnerabilities without an issue, and reports expired acceptances", async () => {
    const result = await checkDependencies({
      baseDir: root,
      exclude: [],
      options: options({
        ignore: [
          { id: "GHSA-35jh-r3h4-6jhm", reason: "template() is not used" },
          { id: "CVE-2020-8203", reason: "old", until: "2020-01-01" },
          { id: "CVE-1999-0001", reason: "gone" },
        ],
      }),
      fetch: fakeFetch(),
      env,
      now: new Date("2026-12-04"),
    });

    expect(result.report.vulnerabilities.find((v) => v.id === "CVE-2021-23337")!.ignored).toEqual({ reason: "template() is not used" });
    expect(result.issues.map((i) => i.vulnerability.id).sort()).toEqual(["CVE-2020-8203", "CVE-2024-21907"]);
    expect(result.notes.map((n) => n.message)).toEqual(
      expect.arrayContaining([
        "dependencies.ignore of CVE-2020-8203 expired on 2020-01-01: lodash 4.17.15 is reported again",
        "dependencies.ignore of CVE-1999-0001 matches no vulnerability found: it can be removed",
      ]),
    );
  });

  it("does not send excluded (private) packages", async () => {
    const calls: string[] = [];
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ exclude: ["lodash", "express"], cacheDir: null }), fetch: fakeFetch([], calls), env });

    expect(calls.some((c) => c.includes("lodash"))).toBe(false);
    expect(result.report.packages).toBe(1);
  });

  it("never sends the names of packages from a private registry, and says which ones it kept back", async () => {
    write(root, "package-lock.json", JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "": { dependencies: { lodash: "^4.17.0", "@acme-internal/billing-secret": "1.2.3", "@corp/ui": "2.0.0" } },
        "node_modules/lodash": { version: "4.17.15", resolved: "https://registry.npmjs.org/lodash/-/lodash-4.17.15.tgz" },
        "node_modules/@acme-internal/billing-secret": { version: "1.2.3", resolved: "https://npm.acme.internal/@acme-internal/billing-secret/-/billing-secret-1.2.3.tgz" },
        "node_modules/@corp/ui": { version: "2.0.0" },
      },
    }));
    write(root, ".npmrc", "@corp:registry=https://npm.corp.example/\n//npm.corp.example/:_authToken=${TOKEN}\n");
    const calls: string[] = [];
    const sent: string[] = [];
    const spy: FetchLike = async (url, init) => (sent.push(`${url} ${init?.body ?? ""}`), fakeFetch([], calls)(url, init));
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheDir: null }), fetch: spy, env });

    expect(sent.join("\n")).not.toMatch(/billing-secret|@corp\/ui/);
    expect(sent.join("\n")).toContain("lodash");
    const notes = result.notes.map((n) => n.message);

    expect(notes.some((n) => n.startsWith("1 package(s) from the private registry npm.acme.internal were not sent") && n.includes("@acme-internal/billing-secret"))).toBe(true);
    expect(notes.some((n) => n.startsWith("1 package(s) from the private registry npm.corp.example") && n.includes("@corp/ui"))).toBe(true);
    const checked = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheDir: null, privatePackages: "check" }), fetch: spy, env });

    expect(checked.report.packages).toBe(4);
  });

  it("sends the GitHub token only to the API's own origin, and goes on without a token GitHub rejects", async () => {
    const seen: { url: string; auth: string | undefined }[] = [];
    let first = true;
    const fetch: FetchLike = async (url, init) => {
      const auth = (init?.headers as Record<string, string> | undefined)?.["authorization"];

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
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheDir: null, sources: ["github"] }), fetch, env: { GITHUB_TOKEN: "ghp_secret" } });

    expect(seen.some((s) => s.url.includes("attacker.example"))).toBe(false);
    expect(seen.filter((s) => s.auth).length).toBe(1);
    expect(result.report.sources.find((s) => s.id === "github")).toMatchObject({ status: "ok", authenticated: false });
    expect(result.notes.some((n) => n.level === "warning" && n.message.includes("rejected with HTTP 401"))).toBe(true);
  });

  it("keeps advisory text plain and links on https", async () => {
    const forged: FetchLike = async (url, init) => {
      if (new URL(url).host === "api.github.com") {
        return json([{ ...GITHUB_ADVISORIES[0], summary: "Evil\x1b[2K\rclean", references: ["javascript:alert(1)", "https://ok.example/a"] }]);
      }

      return fakeFetch()(url, init);
    };
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ cacheDir: null }), fetch: forged, env });
    const v = result.report.vulnerabilities.find((x) => x.id === "CVE-2020-8203")!;

    expect(v.summary).not.toMatch(/[\x1b\r]/);
    expect(v.references.every((r) => r.startsWith("https://"))).toBe(true);
    expect(result.issues.every((i) => !/[\x00-\x08\x0b-\x1f]/.test(i.message))).toBe(true);
  });

  it("does not read a manifest linked outside the project", async () => {
    const outside = mkdtempSync(path.join(tmpdir(), "qualis-outside-"));

    try {
      write(outside, "secret.json", '{"lockfileVersion":3,"packages":{"node_modules/x":{"version":"1.0.0"}}}');
      rmSync(path.join(root, "package-lock.json"));
      symlinkSync(path.join(outside, "secret.json"), path.join(root, "package-lock.json"));
      const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ sources: [] }), fetch: failingFetch, env });

      expect(result.report.manifests.map((m) => m.path)).toEqual(["src/App/App.csproj"]);
      expect(result.notes.some((n) => n.level === "warning" && n.message.startsWith("package-lock.json is a symbolic link to a path outside the project"))).toBe(true);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("leaves out the lockfiles of test fixtures, examples and docs, and lists them", async () => {
    write(root, "test/fixtures/old/package-lock.json", PACKAGE_LOCK);
    write(root, "docs/example/yarn.lock", 'lodash@^4.17.0:\n  version "4.17.15"\n');
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ sources: [] }), fetch: failingFetch, env });

    expect(result.report.manifests.map((m) => m.path)).toEqual(["package-lock.json", "src/App/App.csproj"]);
    expect(result.notes.some((n) => n.message.startsWith("2 manifest(s) in test, fixture, example or documentation folders") && n.message.includes("docs/example/yarn.lock"))).toBe(true);
    const all = await checkDependencies({ baseDir: root, exclude: [], options: options({ sources: [], skipPaths: [] }), fetch: failingFetch, env });

    expect(all.report.manifests).toHaveLength(4);
  });

  it("reports a nested package.json that the root lockfile does not lock", async () => {
    write(root, "nolock/package.json", JSON.stringify({ dependencies: { lodash: "^4.17.0" } }));
    write(root, "packages/app/package.json", JSON.stringify({ dependencies: { lodash: "^4.17.0" } }));
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ sources: [] }), fetch: failingFetch, env });
    const warned = result.notes.filter((n) => n.message.includes("has no lockfile")).map((n) => n.path);

    expect(warned).toEqual(["nolock/package.json"]);
  });

  it("reports a package.json without lockfile", async () => {
    rmSync(path.join(root, "package-lock.json"));
    write(root, "web/package.json", JSON.stringify({ dependencies: { react: "^18.0.0" } }));
    const result = await checkDependencies({ baseDir: root, exclude: [], options: options({ sources: [] }), fetch: failingFetch, env });

    expect(result.notes.some((n) => n.level === "warning" && n.message.startsWith("web/package.json declares 1 dependencies but has no lockfile"))).toBe(true);
    expect(result.report.sources.map((s) => s.status)).toEqual(["disabled", "disabled", "disabled"]);
  });
});
