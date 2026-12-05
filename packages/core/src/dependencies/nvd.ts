// NVD (National Vulnerability Database) vulnerability source.
import { SourceError } from "./source-common.js";
import type { AdvisorySeverity, NvdRecord } from "./source-common.js";
import { sleep, request, failure } from "./http.js";
import type { HttpContext } from "./http.js";
import { severityOf } from "./source-common.js";
import type { SourceOptions } from "./source-common.js";

interface NvdCvss {
  type?: string;
  cvssData?: { version?: string; baseScore?: number; baseSeverity?: string; vectorString?: string };
  baseSeverity?: string;
}

export function fromNvd(cve: {
  id: string;
  vulnStatus?: string;
  published?: string;
  descriptions?: { lang: string; value: string }[];
  metrics?: Record<string, NvdCvss[] | undefined>;
  weaknesses?: { description?: { value: string }[] }[];
  references?: { url: string }[];
}): NvdRecord {
  let cvss: NvdRecord["cvss"];
  let severity: AdvisorySeverity | undefined;

  for (const key of ["cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"]) {
    const list = cve.metrics?.[key] ?? [];
    const metric = list.find((m) => m.type === "Primary") ?? list[0];

    if (!metric?.cvssData) {
      continue;
    }

    cvss = {
      version: metric.cvssData.version ?? key.replace("cvssMetricV", "").replace(/^(\d)(\d)$/, "$1.$2"),
      ...(metric.cvssData.baseScore !== undefined && { score: metric.cvssData.baseScore }),
      ...(metric.cvssData.vectorString && { vector: metric.cvssData.vectorString }),
    };
    severity = severityOf(metric.cvssData.baseSeverity ?? metric.baseSeverity);
    break;
  }

  const summary = cve.descriptions?.find((d) => d.lang === "en")?.value;

  return {
    id: cve.id,
    status: cve.vulnStatus ?? "unknown",
    ...(summary && { summary }),
    ...(severity && { severity }),
    ...(cvss && { cvss }),
    cwes: [...new Set((cve.weaknesses ?? []).flatMap((w) => (w.description ?? []).map((d) => d.value)).filter((v) => /^CWE-\d+$/.test(v)))],
    ...(cve.published && { published: cve.published }),
    references: (cve.references ?? []).map((r) => r.url).slice(0, 10),
  };
}

const NVD = "https://services.nvd.nist.gov/rest/json/cves/2.0";

/**
 * Reads the NVD records of CVEs. NVD indexes products by CPE, not by package-manager name, so it is
 * asked about the CVEs found by the other sources: it confirms them and adds the CVSS score and CWEs.
 * Its public rate limit is 5 requests in 30 seconds (50 with an API key).
 */
export async function queryNvd(
  cves: string[],
  options: SourceOptions & { apiKey?: string },
): Promise<{ records: Map<string, NvdRecord>; fromCache: number; staleSince?: number; error?: string; missing: string[] }> {
  const ctx: HttpContext = { fetch: options.fetch, deadline: Date.now() + options.timeoutMs };
  const records = new Map<string, NvdRecord>();
  let fromCache = 0;
  let staleSince: number | undefined;
  let error: string | undefined;
  const interval = options.apiKey ? 700 : 6500;
  let last = 0;

  for (const id of cves) {
    const cached = await options.cache.get<NvdRecord>(`nvd:${id}`);

    if (cached?.fresh) {
      records.set(id, cached.value);
      fromCache++;
      continue;
    }

    if (!error && !options.offline) {
      try {
        const wait = last + interval - Date.now();

        if (wait > 0) {
          if (Date.now() + wait >= ctx.deadline) {
            throw new SourceError("time limit reached");
          }

          await sleep(wait);
        }

        last = Date.now();
        const response = await request(ctx, `${NVD}?cveId=${encodeURIComponent(id)}`, { headers: { "user-agent": "qualis", ...(options.apiKey && { apiKey: options.apiKey }) } });

        if (!response.ok) {
          throw await failure(response, "NVD");
        }

        const body = (await response.json()) as { vulnerabilities?: { cve: Parameters<typeof fromNvd>[0] }[] };
        const cve = body.vulnerabilities?.[0]?.cve;
        const record: NvdRecord = cve ? fromNvd(cve) : { id, status: "Not in NVD", cwes: [], references: [] };

        records.set(id, record);
        await options.cache.set(`nvd:${id}`, record);
        continue;
      } catch (e) {
        error = (e as Error).message;
      }
    } else if (options.offline) {
      error = "offline mode";
    }

    if (cached) {
      records.set(id, cached.value);
      fromCache++;
      staleSince = Math.min(staleSince ?? Infinity, cached.fetchedAt);
    }
  }

  return { records, fromCache, ...(staleSince !== undefined && { staleSince }), ...(error && { error }), missing: cves.filter((c) => !records.has(c)) };
}
