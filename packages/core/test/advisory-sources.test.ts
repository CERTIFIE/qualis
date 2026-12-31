import { describe, expect, it } from "vitest";
import type { LockedPackage } from "../src/dependencies/locked-package.js";
import { GithubAdvisory } from "../src/dependencies/sources/github-advisory.js";
import {
  AdvisoryCache,
  GithubSource,
  NvdSource,
  OsvSource,
  type Clock,
  type FetchLike,
} from "../src/dependencies/sources/index.js";
import { NvdCve } from "../src/dependencies/sources/nvd-cve.js";
import { OsvAdvisory } from "../src/dependencies/sources/osv-advisory.js";

/** A clock whose sleep only moves the time forward. */
function testClock(): Clock {
  let now = 1_000_000;

  return {
    now: () => now,
    sleep: (ms) => {
      now += ms;

      return Promise.resolve();
    },
  };
}

type Answer = { status?: number; body?: unknown; headers?: Record<string, string> };

/** A fetch that answers each request with the next answer of its URL's list, and records the requests. */
function scriptedFetch(answers: Record<string, Answer[]>, calls: string[] = []): FetchLike {
  return (url, init) => {
    calls.push([init?.method ?? "GET", url, init?.body].filter(Boolean).join(" "));

    const key = Object.keys(answers).find((k) => url.startsWith(k));
    const answer = (key && answers[key]?.shift()) || { status: 404, body: "not scripted" };
    const status = answer.status ?? 200;

    return Promise.resolve({
      ok: status < 300,
      status,
      headers: { get: (name: string) => answer.headers?.[name] ?? null },
      json: () => Promise.resolve(answer.body),
      text: () => Promise.resolve(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body)),
    });
  };
}

const lodash: LockedPackage = {
  ecosystem: "npm",
  name: "lodash",
  version: "4.17.15",
  manifest: "package.json",
  line: 1,
};

function options(fetch: FetchLike, clock = testClock()) {
  return { fetch, clock, cache: new AdvisoryCache(null, 0, clock), offline: false, timeoutMs: 60_000 };
}

describe("OsvAdvisory", () => {
  it("takes the closest later fix of an entry listed by versions only", () => {
    const advisory = OsvAdvisory.of(
      {
        id: "MAL-1",
        details: "First line\nmore",
        severity: [{ type: "CVSS_V3", score: "CVSS:3.1/AV:N" }],
        affected: [
          {
            package: { ecosystem: "npm", name: "lodash" },
            versions: ["4.17.15"],
            ranges: [
              { type: "GIT", events: [{ introduced: "0" }, { fixed: "abc" }] },
              { type: "SEMVER", events: [{ introduced: "5.0.0" }, { fixed: "5.0.1" }] },
              { type: "SEMVER", events: [{ introduced: "6.0.0" }, { fixed: "4.17.20" }] },
            ],
            ecosystem_specific: { severity: "MODERATE" },
          },
        ],
      },
      lodash,
    );

    expect(advisory).toMatchObject({
      summary: "First line",
      fixed: "4.17.20",
      severity: "medium",
      cvss: { version: "3.1", vector: "CVSS:3.1/AV:N" },
      malicious: true,
    });

    expect(advisory.affected).toBeUndefined();
  });

  it("prefers CVSS 4 and leaves the fix unknown without one", () => {
    const advisory = OsvAdvisory.of(
      {
        id: "GHSA-x",
        severity: [
          { type: "CVSS_V3", score: "CVSS:3.0/AV:N" },
          { type: "CVSS_V4", score: "CVSS:4.0/AV:N" },
        ],
      },
      lodash,
    );

    expect(advisory.cvss).toEqual({ version: "4.0", vector: "CVSS:4.0/AV:N" });
    expect("fixed" in advisory).toBe(false);
    expect(advisory.summary).toBeUndefined();
  });
});

describe("GithubAdvisory", () => {
  const base = {
    ghsa_id: "GHSA-1",
    vulnerabilities: [
      {
        package: { ecosystem: "npm", name: "lodash" },
        vulnerable_version_range: "< 4.17.19",
        first_patched_version: "4.17.19",
      },
    ],
  };

  it("reads CVSS 4, then CVSS 3, and skips withdrawn advisories", () => {
    expect(
      GithubAdvisory.of(
        { ...base, cvss_severities: { cvss_v4: { score: 9.1, vector_string: "CVSS:4.0/AV:N" } } },
        lodash,
      )?.cvss,
    ).toEqual({ version: "4.0", score: 9.1, vector: "CVSS:4.0/AV:N" });

    expect(GithubAdvisory.of({ ...base, cvss: { score: null, vector_string: "CVSS:3.1/AV:L" } }, lodash)?.cvss).toEqual(
      {
        version: "3.1",
        vector: "CVSS:3.1/AV:L",
      },
    );

    expect(GithubAdvisory.of({ ...base, withdrawn_at: "2024-01-01" }, lodash)).toBeNull();

    expect(GithubAdvisory.of({ ...base, type: "malware", references: [{ url: "https://x" }] }, lodash)).toMatchObject({
      fixed: "4.17.19",
      malicious: true,
      references: ["https://x"],
    });
  });
});

describe("NvdCve", () => {
  it("reads the primary metric of the newest CVSS version, and the CWEs once", () => {
    expect(
      NvdCve.record({
        id: "CVE-1",
        metrics: {
          cvssMetricV2: [{ cvssData: { baseScore: 5 }, baseSeverity: "MEDIUM" }],
          cvssMetricV31: [
            { type: "Secondary", cvssData: { version: "3.1", baseScore: 4, baseSeverity: "MEDIUM" } },
            {
              type: "Primary",
              cvssData: { version: "3.1", baseScore: 9.8, baseSeverity: "CRITICAL", vectorString: "V" },
            },
          ],
        },
        weaknesses: [
          { description: [{ value: "CWE-79" }, { value: "NVD-CWE-noinfo" }] },
          { description: [{ value: "CWE-79" }] },
        ],
      }),
    ).toEqual({
      id: "CVE-1",
      status: "unknown",
      severity: "critical",
      cvss: { version: "3.1", score: 9.8, vector: "V" },
      cwes: ["CWE-79"],
      references: [],
    });

    expect(
      NvdCve.record({ id: "CVE-2", metrics: { cvssMetricV2: [{ cvssData: {}, baseSeverity: "LOW" }] } }),
    ).toMatchObject({
      severity: "low",
      cvss: { version: "2" },
    });
  });
});

describe("OsvSource", () => {
  it("follows the pages of a package and skips withdrawn entries", async () => {
    const calls: string[] = [];
    const fetch = scriptedFetch(
      {
        "https://api.osv.dev/v1/querybatch": [{ body: { results: [{ vulns: [{ id: "A" }], next_page_token: "t" }] } }],
        "https://api.osv.dev/v1/query": [{ body: { vulns: [{ id: "B" }] } }],
        "https://api.osv.dev/v1/vulns/A": [{ body: { id: "A" } }],
        "https://api.osv.dev/v1/vulns/B": [{ body: { id: "B", withdrawn: "2024-01-01" } }],
      },
      calls,
    );

    const result = await OsvSource.query([lodash], options(fetch));

    expect(result.advisories.get("npm:lodash@4.17.15")?.map((a) => a.id)).toEqual(["A"]);
    expect(calls.some((c) => c.includes('"page_token":"t"'))).toBe(true);
  });

  it("does not check a package one of whose entries cannot be read", async () => {
    const fetch = scriptedFetch({
      "https://api.osv.dev/v1/querybatch": [{ body: { results: [{ vulns: [{ id: "A" }] }] } }],
      "https://api.osv.dev/v1/vulns/A": [{ status: 403, body: "forbidden" }],
    });

    const result = await OsvSource.query([lodash], options(fetch));

    expect(result.advisories.size).toBe(0);
    expect(result.error).toBe("OSV.dev answered HTTP 403: forbidden");
  });

  it("retries a busy server and reports one that does not answer", async () => {
    const fetch = scriptedFetch({
      "https://api.osv.dev/v1/querybatch": [
        { status: 503, headers: { "retry-after": "1" } },
        { body: { results: [{}] } },
      ],
    });

    expect((await OsvSource.query([lodash], options(fetch))).advisories.get("npm:lodash@4.17.15")).toEqual([]);

    const unreachable: FetchLike = () =>
      Promise.reject(new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } }));

    expect((await OsvSource.query([lodash], options(unreachable))).error).toBe(
      "not reachable: fetch failed (ENOTFOUND)",
    );
  });
});

describe("GithubSource", () => {
  it("reports the rate limit with its reset time", async () => {
    const fetch = scriptedFetch({
      "https://api.github.com/advisories": [
        { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1700000000" } },
      ],
    });

    expect((await GithubSource.query([lodash], options(fetch))).error).toBe(
      "rate limit exceeded until 2023-11-14T22:13:20.000Z; set GITHUB_TOKEN for a higher limit",
    );
  });

  it("splits long package lists into several requests", async () => {
    const calls: string[] = [];
    const packages = Array.from({ length: 300 }, (_, i) => ({ ...lodash, name: `package-number-${i}` }));
    const fetch = scriptedFetch(
      { "https://api.github.com/advisories": Array.from({ length: 10 }, () => ({ body: [] })) },
      calls,
    );

    const result = await GithubSource.query(packages, options(fetch));

    expect(calls.length).toBeGreaterThan(1);
    expect(result.advisories.size).toBe(300);
  });
});

describe("NvdSource", () => {
  it("waits between requests and stops at the time limit", async () => {
    const fetch = scriptedFetch({
      "https://services.nvd.nist.gov": [{ body: { vulnerabilities: [] } }, { body: { vulnerabilities: [] } }],
    });

    const result = await NvdSource.query(["CVE-1", "CVE-2"], { ...options(fetch), timeoutMs: 5000 });

    expect(result.records.get("CVE-1")?.status).toBe("Not in NVD");
    expect(result.error).toBe("time limit reached");
    expect(result.missing).toEqual(["CVE-2"]);
  });

  it("is not asked offline", async () => {
    const result = await NvdSource.query(["CVE-1"], { ...options(scriptedFetch({})), offline: true });

    expect(result).toMatchObject({ error: "offline mode", missing: ["CVE-1"], fromCache: 0 });
  });
});
