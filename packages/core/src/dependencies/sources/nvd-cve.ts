import type { AdvisorySeverity, Cvss } from "./advisory.js";
import type { NvdRecord } from "./nvd-record.js";
import { PackageKeys } from "./package-keys.js";

type NvdCvss = {
  type?: string;
  cvssData?: { version?: string; baseScore?: number; baseSeverity?: string; vectorString?: string };
  baseSeverity?: string;
};

/** A CVE of the NVD API. */
export type NvdCveData = {
  id: string;
  vulnStatus?: string;
  published?: string;
  descriptions?: { lang: string; value: string }[];
  metrics?: Record<string, NvdCvss[] | undefined>;
  weaknesses?: { description?: { value: string }[] }[];
  references?: { url: string }[];
};

/** A CVE of the NVD API as a record. */
export class NvdCve {
  /** The metrics in order of preference: the newest CVSS version first. */
  private static readonly METRICS = ["cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"];

  static record(cve: NvdCveData): NvdRecord {
    const { cvss, severity } = NvdCve.score(cve);
    const summary = cve.descriptions?.find((d) => d.lang === "en")?.value;
    const cwes = (cve.weaknesses ?? [])
      .flatMap((w) => (w.description ?? []).map((d) => d.value))
      .filter((v) => /^CWE-\d+$/.test(v));

    return {
      id: cve.id,
      status: cve.vulnStatus ?? "unknown",
      ...(summary && { summary }),
      ...(severity && { severity }),
      ...(cvss && { cvss }),
      cwes: [...new Set(cwes)],
      ...(cve.published && { published: cve.published }),
      references: (cve.references ?? []).map((r) => r.url).slice(0, 10),
    };
  }

  /** The CVSS of the newest version the CVE has (the primary metric of it), and its severity. */
  private static score(cve: NvdCveData): { cvss?: Cvss; severity?: AdvisorySeverity } {
    for (const key of NvdCve.METRICS) {
      const list = cve.metrics?.[key] ?? [];
      const metric = list.find((m) => m.type === "Primary") ?? list[0];
      const data = metric?.cvssData;

      if (data) {
        const severity = PackageKeys.severity(data.baseSeverity ?? metric.baseSeverity);

        return {
          cvss: {
            version: data.version ?? key.replace("cvssMetricV", "").replace(/^(\d)(\d)$/, "$1.$2"),
            ...(data.baseScore !== undefined && { score: data.baseScore }),
            ...(data.vectorString && { vector: data.vectorString }),
          },
          ...(severity && { severity }),
        };
      }
    }

    return {};
  }
}
