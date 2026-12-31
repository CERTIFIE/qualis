import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Report } from "@qualis/schema";
import { CanonicalJson } from "../src/canonical-json.js";
import { ReportFingerprint } from "../src/report-fingerprint.js";

// Only the fields the fingerprint is computed from matter here, not a complete report.
const data = (name: string) => JSON.parse(`{"schemaVersion":"1.0.0","project":{"name":"${name}","key":"k"}}`) as Report;

describe("CanonicalJson", () => {
  it("writes the example of RFC 8785 as the RFC does", () => {
    const value: unknown = JSON.parse(
      String.raw`{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\u20ac$\u000F\u000aA'\u0042\u0022\u005c\\\"\/","literals":[null,true,false]}`,
    );

    expect(CanonicalJson.of(value)).toBe(
      String.raw`{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\u000f\nA'B\"\\\\\"/"}`,
    );
  });

  it("orders the keys by UTF-16 code unit, at every level", () => {
    expect(CanonicalJson.of({ b: { "10": 1, "9": 2 }, B: 1, é: 2, a: 3 })).toBe(
      '{"B":1,"a":3,"b":{"10":1,"9":2},"é":2}',
    );
  });

  it("treats missing values as JSON.stringify does", () => {
    expect(CanonicalJson.of({ a: undefined, b: [undefined, 1] })).toBe('{"b":[null,1]}');
  });
});

describe("ReportFingerprint", () => {
  it("is the SHA-256 of the canonical data", () => {
    const text = '{"project":{"key":"k","name":"Shop"},"schemaVersion":"1.0.0"}';

    expect(ReportFingerprint.of(data("Shop")).value).toBe(createHash("sha256").update(text).digest("hex"));
  });

  it("leaves itself out, so it can be checked on the report that carries it", () => {
    const report = ReportFingerprint.add(data("Shop"));

    expect(ReportFingerprint.of(report)).toEqual(report.fingerprint);
    expect(ReportFingerprint.check(report)).toBe("match");
  });

  it("does not depend on formatting or key order, and changes with any value", () => {
    const report = ReportFingerprint.add(data("Shop"));
    const { fingerprint, project, schemaVersion, ...rest } = report;
    const reordered = { ...rest, fingerprint, schemaVersion, project } as Report;

    expect(ReportFingerprint.check(JSON.parse(JSON.stringify(reordered, null, 4)) as Report)).toBe("match");
    expect(ReportFingerprint.check({ ...report, project: { ...project, name: "Shop2" } })).toBe("mismatch");
  });

  it("says when a report has none", () => {
    expect(ReportFingerprint.check(data("Shop"))).toBe("missing");
  });
});
