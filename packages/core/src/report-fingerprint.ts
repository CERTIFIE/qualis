import { createHash } from "node:crypto";
import type { Report, ReportFingerprint as Fingerprint } from "@qualis/schema";
import { CanonicalJson } from "./canonical-json.js";

/**
 * The fingerprint of a report: the SHA-256 of its data in canonical form, the fingerprint itself left out. It changes
 * when any value changes, and not when the file is formatted again. It says that the data are the same, not who
 * produced them: whoever changes a report can compute a new one, so it is compared with a copy kept elsewhere.
 */
export class ReportFingerprint {
  /** The fingerprint of the data of a report. */
  static of(report: Report): Fingerprint {
    const data = { ...report, fingerprint: undefined };

    return {
      algorithm: "sha256",
      canonicalization: "RFC8785",
      value: createHash("sha256").update(CanonicalJson.of(data), "utf8").digest("hex"),
    };
  }

  /** The report with the fingerprint of its data. */
  static add(report: Report): Report {
    return { ...report, fingerprint: ReportFingerprint.of(report) };
  }

  /** Whether the data still match the fingerprint the report carries; `missing` for a report without one. */
  static check(report: Report): "match" | "mismatch" | "missing" {
    if (!report.fingerprint) {
      return "missing";
    }

    return report.fingerprint.value === ReportFingerprint.of(report).value ? "match" : "mismatch";
  }
}
