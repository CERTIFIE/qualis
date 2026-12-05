import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  analyze,
  checkDependencies,
  compareVersions,
  DEFAULT_SKIPPED_MANIFEST_PATHS,
  inGithubRange,
  osvFix,
  parseNpmLock,
  parsePnpmLock,
  parseProjectFile,
  parseYarnLock,
  toSarif,
  validate,
  type DependencyOptions,
  type FetchLike,
} from "../src/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const CLI_DIR = path.resolve(here, "../../cli");

function write(root: string, file: string, content: string) {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const PACKAGE_LOCK = JSON.stringify(
  {
    name: "demo",
    lockfileVersion: 3,
    packages: {
      "": { name: "demo", dependencies: { lodash: "^4.17.0", express: "^4.0.0" } },
      "node_modules/lodash": { version: "4.17.15", resolved: "https://registry.npmjs.org/lodash/-/lodash-4.17.15.tgz" },
      "node_modules/express": { version: "4.21.2" },
      "node_modules/local": { version: "1.0.0", resolved: "file:../local" },
      "packages/app": { name: "app", version: "0.0.1" },
      "node_modules/app": { resolved: "packages/app", link: true },
    },
  },
  null,
  2,
);

const CSPROJ = `<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup>
    <PackageReference Include="Newtonsoft.Json" Version="12.0.1" />
    <PackageReference Include="Serilog" Version="[3.0,4.0)" />
  </ItemGroup>
</Project>
`;

const OSV_VULNS: Record<string, object> = {
  "GHSA-p6mc-m468-83gw": {
    id: "GHSA-p6mc-m468-83gw",
    aliases: ["CVE-2020-8203"],
    summary: "Prototype Pollution in lodash",
    affected: [{ package: { ecosystem: "npm", name: "lodash" }, ranges: [{ type: "SEMVER", events: [{ introduced: "3.7.0" }, { fixed: "4.17.19" }] }] }],
    database_specific: { severity: "HIGH", cwe_ids: ["CWE-1321"] },
    references: [{ url: "https://github.com/lodash/lodash/issues/4874" }],
  },
  "GHSA-5crp-9r3c-p9vr": {
    id: "GHSA-5crp-9r3c-p9vr",
    aliases: ["CVE-2024-21907"],
    summary: "Improper Handling of Exceptional Conditions in Newtonsoft.Json",
    affected: [{ package: { ecosystem: "NuGet", name: "Newtonsoft.Json" }, ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "0" }, { fixed: "13.0.1" }] }] }],
    database_specific: { severity: "HIGH" },
  },
};

const GITHUB_ADVISORIES = [
  {
    ghsa_id: "GHSA-p6mc-m468-83gw",
    cve_id: "CVE-2020-8203",
    html_url: "https://github.com/advisories/GHSA-p6mc-m468-83gw",
    summary: "Prototype Pollution in lodash",
    severity: "high",
    identifiers: [
      { type: "GHSA", value: "GHSA-p6mc-m468-83gw" },
      { type: "CVE", value: "CVE-2020-8203" },
    ],
    cvss_severities: { cvss_v3: { score: 7.4, vector_string: "CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:H/A:H" } },
    vulnerabilities: [{ package: { ecosystem: "npm", name: "lodash" }, vulnerable_version_range: ">= 3.7.0, < 4.17.19", first_patched_version: "4.17.19" }],
  },
  {
    ghsa_id: "GHSA-35jh-r3h4-6jhm",
    cve_id: "CVE-2021-23337",
    summary: "Command Injection in lodash",
    severity: "high",
    vulnerabilities: [{ package: { ecosystem: "npm", name: "lodash" }, vulnerable_version_range: "< 4.17.21", first_patched_version: "4.17.21" }],
  },
  {
    ghsa_id: "GHSA-old0-0000-0000",
    summary: "Only very old versions",
    severity: "critical",
    vulnerabilities: [{ package: { ecosystem: "npm", name: "lodash" }, vulnerable_version_range: "< 2.0.0", first_patched_version: "2.0.0" }],
  },
];

const NVD: Record<string, object> = {
  "CVE-2020-8203": { id: "CVE-2020-8203", vulnStatus: "Analyzed", metrics: { cvssMetricV31: [{ type: "Primary", cvssData: { version: "3.1", baseScore: 7.4, baseSeverity: "HIGH", vectorString: "CVSS:3.1/AV:N" } }] } },
  "CVE-2021-23337": { id: "CVE-2021-23337", vulnStatus: "Analyzed", metrics: { cvssMetricV31: [{ type: "Primary", cvssData: { version: "3.1", baseScore: 7.2, baseSeverity: "HIGH" } }] }, weaknesses: [{ description: [{ value: "CWE-94" }] }] },
  "CVE-2024-21907": { id: "CVE-2024-21907", vulnStatus: "Modified", metrics: { cvssMetricV31: [{ type: "Primary", cvssData: { version: "3.1", baseScore: 7.5, baseSeverity: "HIGH" } }] } },
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

/** A fake of the three APIs; `down` lists the hosts that fail. */
function fakeFetch(down: string[] = [], calls: string[] = []): FetchLike {
  return async (url, init) => {
    calls.push(url);
    const host = new URL(url).host;

    if (down.includes(host)) {
      return json({ message: "unavailable" }, 400);
    }

    if (url.endsWith("/v1/querybatch")) {
      const { queries } = JSON.parse(init!.body!) as { queries: { package: { name: string }; version: string }[] };
      const ids: Record<string, string[]> = { "lodash@4.17.15": ["GHSA-p6mc-m468-83gw"], "Newtonsoft.Json@12.0.1": ["GHSA-5crp-9r3c-p9vr"] };

      return json({ results: queries.map((q) => ({ vulns: (ids[`${q.package.name}@${q.version}`] ?? []).map((id) => ({ id })) })) });
    }

    const vuln = /\/v1\/vulns\/(.+)$/.exec(url);

    if (vuln) {
      return json(OSV_VULNS[decodeURIComponent(vuln[1]!)]);
    }

    if (host === "api.github.com") {
      const params = new URL(url).searchParams;

      return json(params.get("ecosystem") === "npm" && params.get("affects")!.includes("lodash@4.17.15") ? GITHUB_ADVISORIES : []);
    }

    if (host === "services.nvd.nist.gov") {
      const id = new URL(url).searchParams.get("cveId")!;

      return json({ vulnerabilities: NVD[id] ? [{ cve: NVD[id] }] : [] });
    }

    throw new Error(`unexpected ${url}`);
  };
}

const failingFetch: FetchLike = async () => {
  throw new TypeError("fetch failed");
};

describe("versions", () => {
  it("compares npm and NuGet versions", () => {
    expect(compareVersions("4.17.15", "4.17.19")).toBeLessThan(0);
    expect(compareVersions("1.2", "1.2.0.0")).toBe(0);
    expect(compareVersions("1.0.0-beta.2", "1.0.0-beta.10")).toBeLessThan(0);
    expect(compareVersions("1.0.0-rc.1", "1.0.0")).toBeLessThan(0);
    expect(compareVersions("13.0.1", "12.0.3")).toBeGreaterThan(0);
  });
  it("evaluates GitHub ranges", () => {
    expect(inGithubRange("4.17.15", ">= 3.7.0, < 4.17.19")).toBe(true);
    expect(inGithubRange("4.17.19", ">= 3.7.0, < 4.17.19")).toBe(false);
    expect(inGithubRange("1.2.3", "= 1.2.3")).toBe(true);
    expect(inGithubRange("2.0", "<= 2.0.0")).toBe(true);
  });
  it("finds the fix of an OSV range", () => {
    const events = [{ introduced: "0" }, { fixed: "1.5.0" }, { introduced: "2.0.0" }, { fixed: "2.3.1" }];

    expect(osvFix("1.0.0", events)).toBe("1.5.0");
    expect(osvFix("2.1.0", events)).toBe("2.3.1");
    expect(osvFix("1.7.0", events)).toBeUndefined();
    expect(osvFix("3.0.0", [{ introduced: "1.0.0" }])).toBeNull();
    expect(osvFix("1.0.0", [{ introduced: "0" }, { last_affected: "1.2.0" }])).toBeNull();
  });
});

describe("manifests", () => {
  it("reads npm lockfiles, skipping links, workspace members and local packages", () => {
    const packages = parseNpmLock(PACKAGE_LOCK, "package-lock.json");

    expect(packages.map((p) => `${p.name}@${p.version}`)).toEqual(["lodash@4.17.15", "express@4.21.2"]);
    expect(packages[0]).toMatchObject({ direct: true, dev: false, line: 12 });
  });
  it("reads pnpm lockfiles of versions 5, 6 and 9", () => {
    const v9 = "lockfileVersion: '9.0'\n\npackages:\n\n  '@babel/core@7.24.0':\n    resolution: {integrity: sha512-x}\n\n  lodash@4.17.15:\n    resolution: {integrity: sha512-y}\n\nsnapshots:\n\n  lodash@4.17.15: {}\n";

    expect(parsePnpmLock(v9, "pnpm-lock.yaml").map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual(["@babel/core@7.24.0:5", "lodash@4.17.15:8"]);
    const v6 = "lockfileVersion: '6.0'\npackages:\n  /react-dom@18.2.0(react@18.2.0):\n    dev: true\n  /react@18.2.0:\n    dev: false\n";

    expect(parsePnpmLock(v6, "x")).toMatchObject([{ name: "react-dom", version: "18.2.0", dev: true }, { name: "react", dev: false }]);
    const v5 = "lockfileVersion: 5.4\npackages:\n  /@types/node/18.0.0:\n    dev: true\n  /ws/8.0.0_bufferutil@4.0.0:\n    dev: false\n";

    expect(parsePnpmLock(v5, "x").map((p) => `${p.name}@${p.version}`)).toEqual(["@types/node@18.0.0", "ws@8.0.0"]);
  });
  it("reads yarn lockfiles, classic and Berry", () => {
    const classic = '# yarn lockfile v1\n\n"@babel/code-frame@^7.0.0", "@babel/code-frame@^7.10.4":\n  version "7.12.13"\n  resolved "https://x"\n\nlodash@^4.17.0:\n  version "4.17.15"\n';

    expect(parseYarnLock(classic, "yarn.lock").map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual(["@babel/code-frame@7.12.13:3", "lodash@4.17.15:7"]);
    const berry = '__metadata:\n  version: 6\n\n"lodash@npm:^4.17.0":\n  version: 4.17.15\n  resolution: "lodash@npm:4.17.15"\n\n"app@workspace:.":\n  version: 0.0.0-use.local\n';

    expect(parseYarnLock(berry, "yarn.lock").map((p) => `${p.name}@${p.version}`)).toEqual(["lodash@4.17.15"]);
  });
  it("reads .NET project files with central package versions, and reports ranges", () => {
    const central = new Map([["polly", "8.2.0"]]);
    const text = CSPROJ.replace("</ItemGroup>", '<PackageReference Include="Polly" />\n  </ItemGroup>');
    const result = parseProjectFile(text, "App.csproj", central);

    expect(result.packages.map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual(["Newtonsoft.Json@12.0.1:3", "Polly@8.2.0:5"]);
    expect(result.unresolved).toEqual(["Serilog [3.0,4.0)"]);
  });
});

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
