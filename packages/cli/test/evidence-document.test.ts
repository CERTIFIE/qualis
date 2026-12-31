import { describe, expect, it } from "vitest";
import type { DependencyVulnerability, Report } from "@qualis/schema";
import { EvidenceDocument } from "../src/evidence/evidence-document.js";
import { report } from "./report-kit.js";

describe("EvidenceDocument", () => {
  it("lists the vulnerable packages, the accepted ones with their reason and the worst findings first", () => {
    const r = report();
    const issue = (severity: string, message: string, type = "bug", ruleId = "t:r") =>
      ({ ruleId, type, severity, message, path: "a.ts", range: { startLine: 7 } }) as Report["issues"][number];
    const vulnerability = {
      id: "GHSA-1",
      aliases: ["CVE-2026-1"],
      package: "left",
      version: "1.0",
      severity: "high",
    } as DependencyVulnerability;

    r.issues = [
      issue("minor", "small"),
      issue("blocker", "worst"),
      issue("major", "smell", "code-smell"),
      issue("critical", "package", "vulnerability", "dependencies:vulnerable-dependency"),
      ...Array.from({ length: 9 }, () => issue("info", "note")),
    ];

    r.dependencies = {
      manifests: [],
      packages: 3,
      sources: [{ id: "osv", name: "OSV", status: "ok", checked: 3, total: 3, fromCache: 0 }],
      vulnerabilities: [vulnerability, { ...vulnerability, id: "GHSA-2", ignored: { reason: "not reachable" } }],
    };

    r.diagnostics = [{ level: "warning", source: "core", message: "not parsed", path: "b.ts" }];

    const data = EvidenceDocument.data(r, { allIssues: true, dayRate: null });

    expect(data["vulnerabilities"]).toMatchObject({
      checked: 3,
      total: 1,
      open: [{ id: "CVE-2026-1", package: "left", fixed: "–" }],
      accepted: [{ id: "GHSA-2", reason: "not reachable" }],
    });

    expect(data["findings"]).toMatchObject({
      total: 11,
      more: 1,
      issues: [{ message: "worst", place: "a.ts:7" }, {}, {}, {}, {}, {}, {}, {}, {}, {}],
    });

    expect(data["annex"]).toMatchObject({ total: 13 });
    expect(data["limits"]).toEqual([{ text: "b.ts: not parsed" }]);
  });
});
