import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { DependencyVulnerability } from "@qualis/schema";
import { describe, expect, it } from "vitest";
import { DependencyIssues } from "../src/dependencies/dependency-issues.js";
import { Registries } from "../src/dependencies/registries.js";
import { AdvisoryCache, type Clock } from "../src/dependencies/sources/index.js";
import { NvdCve } from "../src/dependencies/sources/nvd-cve.js";
import { Versions } from "../src/dependencies/versions.js";
import { VulnerabilityMessage } from "../src/dependencies/vulnerability-message.js";
import { DependencyGraph } from "../src/dependencies/workspace/dependency-graph.js";

const fixedClock = (now: number): Clock => ({ now: () => now, sleep: () => Promise.resolve() });

describe("Registries", () => {
  it("keeps the hosts of private registries only", () => {
    expect(Registries.privateRegistry("https://npm.example.com/pkg.tgz")).toBe("npm.example.com");
    expect(Registries.privateRegistry("https://registry.npmjs.org/pkg.tgz")).toBeUndefined();
    expect(Registries.privateRegistry("file:../pkg")).toBeUndefined();
    expect(Registries.privateRegistry("https://[bad")).toBeUndefined();
    expect(Registries.privateRegistry(undefined)).toBeUndefined();
  });

  it("reads the default and scoped registries of .npmrc and .yarnrc.yml", () => {
    const config = Registries.parseConfig(
      "registry=https://npm.example.com/\n@acme:registry=https://acme.example.com/\n@pub:registry=https://registry.npmjs.org/\n",
      'npmRegistryServer: "https://yarn.example.com"\nnpmScopes:\n  "@corp":\n    npmRegistryServer: "https://corp.example.com"\n  other:\n    npmAlwaysAuth: true\nnext: 1\n    npmRegistryServer: "https://ignored.example.com"\n',
    );

    expect(config.all).toBe("yarn.example.com");

    expect([...config.scopes]).toEqual([
      ["@acme", "acme.example.com"],
      ["@corp", "corp.example.com"],
    ]);

    expect(Registries.parseConfig(null, null)).toEqual({ scopes: new Map() });
  });
});

describe("Versions", () => {
  it("orders versions, pre-releases and text", () => {
    expect(Versions.compare("1.0.0-alpha", "1.0.0-alpha.1")).toBeLessThan(0);
    expect(Versions.compare("1.0.0-alpha.1", "1.0.0-alpha")).toBeGreaterThan(0);
    expect(Versions.compare("1.0.0-1", "1.0.0-alpha")).toBeLessThan(0);
    expect(Versions.compare("1.0.0-beta", "1.0.0-alpha")).toBeGreaterThan(0);
    expect(Versions.compare("1.0.0-rc.1", "1.0.0-rc.1")).toBe(0);
    expect(Versions.compare("v1.2.3+build", "1.2.3")).toBe(0);
    expect(Versions.compare("1.0.0", "latest")).toBeLessThan(0);
    expect(Versions.compare("latest", "1.0.0")).toBeGreaterThan(0);
    expect(Versions.compare("next", "latest")).toBeGreaterThan(0);
    expect(Versions.isVersion("^1.0.0")).toBe(false);
  });

  it("checks every constraint of a GitHub range", () => {
    expect(Versions.inGithubRange("1.0.0", "= 1.0.0")).toBe(true);
    expect(Versions.inGithubRange("1.0.0", "1.0.0")).toBe(true);
    expect(Versions.inGithubRange("2.0", "<= 2.0.0, > 1.0")).toBe(true);
    expect(Versions.inGithubRange("1.0.0", ">=")).toBe(false);
    expect(Versions.inGithubRange("1.0.0", " , ")).toBe(false);
  });

  it("finds the fix of OSV ranges with last_affected, limit and open ends", () => {
    expect(Versions.osvFix("1.5.0", [{ introduced: "1.0.0" }, { last_affected: "1.5.0" }])).toBeNull();
    expect(Versions.osvFix("1.6.0", [{ introduced: "1.0.0" }, { last_affected: "1.5.0" }])).toBeUndefined();
    expect(Versions.osvFix("3.0.0", [{ introduced: "0" }])).toBeNull();
    expect(Versions.osvFix("0.5.0", [{ introduced: "1.0.0" }, { fixed: "2.0.0" }])).toBeUndefined();
    expect(Versions.osvFix("1.0.0", [{ fixed: "2.0.0" }, { introduced: "0" }, { limit: "3.0.0" }])).toBe("2.0.0");

    expect(Versions.osvRangeText([{ introduced: "0" }, { last_affected: "1.0.0" }, { introduced: "2.0.0" }])).toBe(
      "<= 1.0.0 | >= 2.0.0",
    );
  });
});

describe("VulnerabilityMessage", () => {
  const base: DependencyVulnerability = {
    id: "CVE-1",
    aliases: ["CVE-1"],
    ecosystem: "npm",
    package: "a",
    version: "1.0.0",
    severity: "unknown",
    summary: "Bad  thing ",
    sources: ["osv"],
    references: [],
    locations: [],
  };

  it("says how the package is used and what to do", () => {
    expect(VulnerabilityMessage.of({ ...base, direct: true, dev: true, fixedVersion: null })).toBe(
      "a 1.0.0 (direct dev dependency) has a known vulnerability: CVE-1 – Bad thing. No fixed version is available: replace or remove the package.",
    );

    expect(VulnerabilityMessage.of({ ...base, malicious: true })).toBe(
      "a 1.0.0 is a known malicious package: CVE-1 – Bad thing. Check the advisory for a fixed version.",
    );
  });
});

describe("DependencyIssues", () => {
  it("turns the rule off, or fixes its severity", () => {
    expect(DependencyIssues.dependencyRule({ enabled: false }, ["npm"])).toBeNull();
    expect(DependencyIssues.dependencyRule("off", ["npm"])).toBeNull();

    expect(DependencyIssues.dependencyRule({ severity: "minor" }, ["NuGet"])).toMatchObject({
      severity: "minor",
      languages: ["csharp"],
    });

    expect(DependencyIssues.dependencyRule("on", [])?.severity).toBe("major");
    expect(DependencyIssues.dependencyRule("critical", [])?.severity).toBe("critical");
  });
});

describe("AdvisoryCache", () => {
  it("ignores an entry of another key and stops writing after a failure", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-cache-"));

    try {
      const cache = new AdvisoryCache(dir, 1000, fixedClock(5000));

      await cache.set("a", 1);

      expect(await cache.get("a")).toEqual({ value: 1, fetchedAt: 5000, fresh: true });
      expect(await new AdvisoryCache(dir, 1000, fixedClock(7000)).get("a")).toMatchObject({ fresh: false });

      const file = path.join(dir, "blocked");

      writeFileSync(file, "");

      const broken = new AdvisoryCache(path.join(file, "sub"), 1000, fixedClock(0));

      await broken.set("a", 1);

      expect(broken.writeError).not.toBeNull();
      expect(await broken.get("a")).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("NvdCve", () => {
  it("keeps the published date and the first references, and reads a CVE without metrics", () => {
    const references = Array.from({ length: 12 }, (_, i) => ({ url: `https://example.com/${i}` }));

    expect(NvdCve.record({ id: "CVE-1", vulnStatus: "Analyzed", published: "2024-01-01", references })).toMatchObject({
      status: "Analyzed",
      published: "2024-01-01",
      references: references.slice(0, 10).map((r) => r.url),
    });
  });
});

describe("DependencyGraph", () => {
  it("visits a package again only when production code reaches it after dev code did", () => {
    const graph: Record<string, string[]> = { a: ["c"], b: ["c"], c: [] };
    const visits: string[] = [];
    const packages = DependencyGraph.walk(
      [
        { name: "b", ref: "1.0.0", dev: true },
        { name: "a", ref: "1.0.0", dev: false },
        { name: "c", ref: "1.0.0", dev: false },
      ],
      (edge) => {
        visits.push(edge.name);

        return {
          key: edge.name,
          name: edge.name,
          version: "1.0.0",
          deps: (graph[edge.name] ?? []).map((name) => ({ name, ref: "1.0.0", dev: false })),
        };
      },
    );

    expect(packages.map((p) => [p.name, p.direct, p.dev])).toEqual([
      ["b", true, true],
      ["a", true, false],
      ["c", true, false],
    ]);

    expect(visits.filter((v) => v === "c")).toHaveLength(3);
  });
});
