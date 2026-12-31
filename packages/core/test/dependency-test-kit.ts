import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Clock, FetchLike } from "../src/index.js";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const CLI_DIR = path.resolve(here, "../../cli");

export function write(root: string, file: string, content: string) {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

export const PACKAGE_LOCK = JSON.stringify(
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

export const CSPROJ = `<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup>
    <PackageReference Include="Newtonsoft.Json" Version="12.0.1" />
    <PackageReference Include="Serilog" Version="[3.0,4.0)" />
  </ItemGroup>
</Project>
`;

export const OSV_VULNS: Record<string, object> = {
  "GHSA-p6mc-m468-83gw": {
    id: "GHSA-p6mc-m468-83gw",
    aliases: ["CVE-2020-8203"],
    summary: "Prototype Pollution in lodash",
    affected: [
      {
        package: { ecosystem: "npm", name: "lodash" },
        ranges: [{ type: "SEMVER", events: [{ introduced: "3.7.0" }, { fixed: "4.17.19" }] }],
      },
    ],
    database_specific: { severity: "HIGH", cwe_ids: ["CWE-1321"] },
    references: [{ url: "https://github.com/lodash/lodash/issues/4874" }],
  },
  "GHSA-5crp-9r3c-p9vr": {
    id: "GHSA-5crp-9r3c-p9vr",
    aliases: ["CVE-2024-21907"],
    summary: "Improper Handling of Exceptional Conditions in Newtonsoft.Json",
    affected: [
      {
        package: { ecosystem: "NuGet", name: "Newtonsoft.Json" },
        ranges: [{ type: "ECOSYSTEM", events: [{ introduced: "0" }, { fixed: "13.0.1" }] }],
      },
    ],
    database_specific: { severity: "HIGH" },
  },
};

export const GITHUB_ADVISORIES = [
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
    vulnerabilities: [
      {
        package: { ecosystem: "npm", name: "lodash" },
        vulnerable_version_range: ">= 3.7.0, < 4.17.19",
        first_patched_version: "4.17.19",
      },
    ],
  },
  {
    ghsa_id: "GHSA-35jh-r3h4-6jhm",
    cve_id: "CVE-2021-23337",
    summary: "Command Injection in lodash",
    severity: "high",
    vulnerabilities: [
      {
        package: { ecosystem: "npm", name: "lodash" },
        vulnerable_version_range: "< 4.17.21",
        first_patched_version: "4.17.21",
      },
    ],
  },
  {
    ghsa_id: "GHSA-old0-0000-0000",
    summary: "Only very old versions",
    severity: "critical",
    vulnerabilities: [
      {
        package: { ecosystem: "npm", name: "lodash" },
        vulnerable_version_range: "< 2.0.0",
        first_patched_version: "2.0.0",
      },
    ],
  },
];

export const NVD: Record<string, object> = {
  "CVE-2020-8203": {
    id: "CVE-2020-8203",
    vulnStatus: "Analyzed",
    metrics: {
      cvssMetricV31: [
        {
          type: "Primary",
          cvssData: { version: "3.1", baseScore: 7.4, baseSeverity: "HIGH", vectorString: "CVSS:3.1/AV:N" },
        },
      ],
    },
  },
  "CVE-2021-23337": {
    id: "CVE-2021-23337",
    vulnStatus: "Analyzed",
    metrics: {
      cvssMetricV31: [{ type: "Primary", cvssData: { version: "3.1", baseScore: 7.2, baseSeverity: "HIGH" } }],
    },
    weaknesses: [{ description: [{ value: "CWE-94" }] }],
  },
  "CVE-2024-21907": {
    id: "CVE-2024-21907",
    vulnStatus: "Modified",
    metrics: {
      cvssMetricV31: [{ type: "Primary", cvssData: { version: "3.1", baseScore: 7.5, baseSeverity: "HIGH" } }],
    },
  },
};

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  json: () => Promise.resolve(body),
  text: () => Promise.resolve(JSON.stringify(body)),
});

/** A fake of the three APIs; `down` lists the hosts that fail. */
/**
 * A clock whose waits return at once and move its time forward: the retries, the NVD interval and the deadlines run as
 * they would, without real timers, so the tests never depend on the machine's speed.
 */
export function testClock(): Clock {
  let now = Date.now();

  return {
    now: () => now,
    sleep: (ms) => {
      now += ms;

      return Promise.resolve();
    },
  };
}

/** The answer of the fake APIs to one request. */
export function fakeAnswer(url: string, init: Parameters<FetchLike>[1], down: string[]): ReturnType<typeof json> {
  const host = new URL(url).host;

  if (down.includes(host)) {
    return json({ message: "unavailable" }, 400);
  }

  if (url.endsWith("/v1/querybatch")) {
    const { queries } = JSON.parse(init!.body!) as { queries: { package: { name: string }; version: string }[] };
    const ids: Record<string, string[]> = {
      "lodash@4.17.15": ["GHSA-p6mc-m468-83gw"],
      "Newtonsoft.Json@12.0.1": ["GHSA-5crp-9r3c-p9vr"],
    };

    return json({
      results: queries.map((q) => ({ vulns: (ids[`${q.package.name}@${q.version}`] ?? []).map((id) => ({ id })) })),
    });
  }

  const vuln = /\/v1\/vulns\/(.+)$/.exec(url);

  if (vuln) {
    return json(OSV_VULNS[decodeURIComponent(vuln[1])]);
  }

  if (host === "api.github.com") {
    const params = new URL(url).searchParams;

    return json(
      params.get("ecosystem") === "npm" && params.get("affects")!.includes("lodash@4.17.15") ? GITHUB_ADVISORIES : [],
    );
  }

  if (host === "services.nvd.nist.gov") {
    const id = new URL(url).searchParams.get("cveId")!;

    return json({ vulnerabilities: NVD[id] ? [{ cve: NVD[id] }] : [] });
  }

  throw new Error(`unexpected ${url}`);
}

export function fakeFetch(down: string[] = [], calls: string[] = []): FetchLike {
  return (url, init) => {
    calls.push(url);

    try {
      return Promise.resolve(fakeAnswer(url, init, down));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  };
}

export const failingFetch: FetchLike = () => Promise.reject(new TypeError("fetch failed"));
