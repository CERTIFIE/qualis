import type { AdvisorySeverity, Cvss } from "./advisory.js";

/** What NVD says about a CVE. */
export interface NvdRecord {
  id: string;
  status: string;
  summary?: string;
  severity?: AdvisorySeverity;
  cvss?: Cvss;
  cwes: string[];
  published?: string;
  references: string[];
}
