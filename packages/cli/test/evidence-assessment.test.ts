import { describe, expect, it } from "vitest";
import type { DependencyReport, DependencyVulnerability, Report } from "@qualis/schema";
import { ComplianceMap } from "../src/evidence/compliance-map.js";
import { EvidenceAssessment } from "../src/evidence/evidence-assessment.js";
import { report } from "./report-kit.js";

const FILE = { path: "a.ts", language: "typescript" } as Report["files"][number];
const OSV = { id: "osv", name: "OSV", status: "ok" } as DependencyReport["sources"][number];
const MANIFEST = { path: "package.json" } as DependencyReport["manifests"][number];
const VULNERABILITY = { id: "GHSA-1", package: "x", version: "1" } as DependencyVulnerability;

function withDependencies(changes: Partial<DependencyReport>, unchecked?: number): Report {
  const base = report();

  base.files = [FILE];
  base.dependencies = { packages: 10, manifests: [MANIFEST], sources: [OSV], vulnerabilities: [], ...changes };

  if (unchecked !== undefined) {
    base.measures.overall.uncheckedDependencies = unchecked;
  }

  return base;
}

const dependencies = (r: Report) => EvidenceAssessment.of(r).dependencies;

describe("evidence on the code", () => {
  it("is there when files were analysed, whatever the outcome, which it tells", () => {
    const r = report();

    r.files = [FILE];
    r.qualityGate.status = "failed";
    r.measures.overall.issues.vulnerabilities = 3;

    const { status, text } = EvidenceAssessment.of(r).code;

    expect(status).toBe("evidence");
    expect(text).toContain("3 vulnerabilities");
    expect(text).toContain("Quality gate failed");
  });

  it("is partial when files could not be analysed, and missing when none was", () => {
    const r = report();

    expect(EvidenceAssessment.of(r).code.status).toBe("none");
    r.files = [FILE];
    r.measures.overall.failedFiles = 1;
    expect(EvidenceAssessment.of(r).code.status).toBe("partial");
  });
});

describe("evidence on security testing", () => {
  it("is never complete: Qualis does not run the software", () => {
    const r = report();

    r.files = [FILE];

    r.measures.overall.tests = {
      total: 5,
      passed: 4,
      failed: 1,
      errors: 0,
      skipped: 0,
      durationMs: 1,
      successDensity: 80,
    };

    const { status, text } = EvidenceAssessment.of(r).testing;

    expect(status).toBe("partial");
    expect(text).toContain("5 tests, 1 failed");
    expect(text).toContain("Dynamic and penetration tests are not part");
  });
});

describe("evidence on the dependencies", () => {
  it("is there when every package was checked", () => {
    const { status, text } = dependencies(
      withDependencies({
        vulnerabilities: [VULNERABILITY, { ...VULNERABILITY, ignored: { reason: "not reachable" } }],
      }),
    );

    expect(status).toBe("evidence");

    expect(text).toBe(
      "10 package versions checked against OSV: 1 known vulnerabilities open, 1 accepted by the project with a reason.",
    );
  });

  it.each([
    ["private packages", withDependencies({ privatePackages: 2 }), "2 packages from private registries"],
    ["excluded packages", withDependencies({ excludedPackages: 1 }), "1 packages excluded"],
    ["packages no source could check", withDependencies({}, 4), "6 package versions checked"],
    ["a source that failed", withDependencies({ sources: [OSV, { ...OSV, id: "github", status: "failed" }] }), "OSV"],
  ])("is partial with %s", (_what, r, expected) => {
    expect(dependencies(r).status).toBe("partial");
    expect(dependencies(r).text).toContain(expected);
  });

  it.each([
    ["the check was off", report()],
    ["there is no package", withDependencies({ packages: 0 })],
    ["every search source was off", withDependencies({ sources: [{ ...OSV, status: "disabled" }] })],
    ["no package could be checked", withDependencies({}, 10)],
  ])("is missing when %s", (_what, r) => {
    expect(dependencies(r).status).toBe("none");
  });

  it("says nothing complete about suppliers and components", () => {
    const assessed = EvidenceAssessment.of(withDependencies({ privatePackages: 2 }));

    expect(assessed.suppliers.status).toBe("partial");
    expect(assessed.components.status).toBe("partial");
    expect(assessed.components.text).toContain("12 packages counted in 1 manifests");
  });
});

describe("the compliance map", () => {
  it("names each framework once, with a secure link to its text", () => {
    const names = ComplianceMap.FRAMEWORKS.map((f) => f.name);

    expect(new Set(names).size).toBe(names.length);
    expect(ComplianceMap.FRAMEWORKS.every((f) => f.url.startsWith("https://") && f.requirements.length > 0)).toBe(true);
  });
});
