import type { Metadata } from "next";
import Link from "next/link";
import type { DependencySourceStatus, DependencyVulnerability, VulnerabilitySeverity } from "@qualis/schema";
import { CircleCheck, CircleMinus, CircleX, ExternalLink, Package, ShieldCheck, TriangleAlert } from "@/components/icons";
import { EmptyProject } from "@/components/EmptyProject";
import { ProjectHeader } from "@/components/ProjectHeader";
import { cx } from "@/components/ui";
import { Badge } from "@/components/common/Badge";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { fInt } from "@/lib/format";
import { loadProject, param, projectHref, type SearchParams } from "@/lib/project";

type Props = { params: Promise<{ project: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Dependencies · ${decodeURIComponent((await params).project)}` };
}

const SEVERITY_CLASS: Record<VulnerabilitySeverity, string> = { critical: "b-fail", high: "b-fail", medium: "b-warn", low: "b-nd", unknown: "b-nd" };
const SEVERITY_TEXT: Record<VulnerabilitySeverity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low", unknown: "Unknown severity" };
const SOURCE_SHORT: Record<string, string> = { osv: "OSV", github: "GitHub", nvd: "NVD" };

function sourceBadge(s: DependencySourceStatus) {
  const what = s.id === "nvd" ? "CVEs confirmed" : "packages checked";

  if (s.status === "disabled") {
    return (
      <Badge className="b-nd" title={s.message}>
        <CircleMinus aria-hidden strokeWidth={1.75} /> disabled
      </Badge>
    );
  }

  if (s.status === "ok") {
    return (
      <Badge className="b-ok" title={s.message}>
        <CircleCheck aria-hidden strokeWidth={1.75} /> {fInt(s.checked)} {what}
      </Badge>
    );
  }

  return (
    <Badge className={s.status === "failed" ? "b-fail" : "b-warn"} title={s.message}>
      {s.status === "failed" ? <CircleX aria-hidden strokeWidth={1.75} /> : <TriangleAlert aria-hidden strokeWidth={1.75} />}
      {s.status === "failed" ? "not reachable" : `${fInt(s.checked)} of ${fInt(s.total)} ${what}`}
    </Badge>
  );
}

const advisoryUrl = (v: DependencyVulnerability) => v.references[0] ?? `https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`;

export default async function DependenciesPage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const deps = report.dependencies;
  const onlyPath = param(sp, "path");
  const vulnerabilities = (deps?.vulnerabilities ?? []).filter((v) => !onlyPath || v.locations.some((l) => l.path === onlyPath));
  const open = vulnerabilities.filter((v) => !v.ignored);
  const accepted = vulnerabilities.filter((v) => v.ignored);
  const problems = (deps?.sources ?? []).filter((s) => s.status === "partial" || s.status === "failed" || s.staleSince);
  const notes = report.diagnostics.filter((d) => d.source === "dependencies" && d.level !== "info");

  const row = (v: DependencyVulnerability) => (
    <tr key={`${v.ecosystem}:${v.package}@${v.version}:${v.id}`} className={cx(v.ignored && "opacity-60")}>
      <td className="wrap" style={{ minWidth: 220 }}>
        <div className="font-medium">
          {v.package} <span className="mono text-xs">{v.version}</span>
        </div>
        <div className="text-[11.5px] text-faint">
          {v.ecosystem}
          {v.direct === true ? " · direct" : v.direct === false ? " · transitive" : ""}
          {v.dev ? " · dev" : ""}
          {" · "}
          {v.locations.map((l) => `${l.path}:${l.line}`).join(", ")}
        </div>
      </td>
      <td className="wrap" style={{ minWidth: 320 }}>
        <a className="row-link font-medium" href={advisoryUrl(v)} target="_blank" rel="noreferrer noopener">
          {v.id} <ExternalLink aria-hidden className="inline size-3" />
        </a>
        <div className="text-xs">{v.summary}</div>
        {v.aliases.length > 1 && <div className="mono text-[11px] text-faint">{v.aliases.filter((a) => a !== v.id).join(" · ")}</div>}
        {v.ignored && (
          <div className="text-xs text-faint">
            Accepted: {v.ignored.reason}
            {v.ignored.until ? ` (until ${v.ignored.until})` : ""}
          </div>
        )}
      </td>
      <td>
        <Badge className={v.malicious ? "b-fail" : SEVERITY_CLASS[v.severity]}>{v.malicious ? "Malicious" : SEVERITY_TEXT[v.severity]}</Badge>
        {v.cvss?.score !== undefined && (
          <div className="mono text-[11px] text-faint" title={v.cvss.vector}>
            CVSS {v.cvss.version} {v.cvss.score} · {SOURCE_SHORT[v.cvss.source]}
          </div>
        )}
      </td>
      <td className="wrap text-xs">
        {v.fixedVersion ? (
          <span className="mono">{v.fixedVersion}</span>
        ) : v.fixedVersion === null ? (
          <span className="text-faint">no fix</span>
        ) : (
          <span className="text-faint">unknown</span>
        )}
        {v.affectedVersions && <div className="mono text-[11px] text-faint">affected {v.affectedVersions}</div>}
      </td>
      <td className="text-xs">{v.sources.map((s) => SOURCE_SHORT[s]).join(" · ")}</td>
    </tr>
  );

  return (
    <>
      <ProjectHeader project={project} analysis={analysis} report={report} active="dependencies" analysisParam={analysisParam} />
      <div className="wrap">
        {!deps ? (
          <div className="card">
            <Empty icon={Package} title="Dependency check not run">
              This analysis did not check the dependencies (disabled with <span className="mono">dependencies.enabled: false</span> or <span className="mono">--no-dependencies</span>).
            </Empty>
          </div>
        ) : (
          <>
            <div className="card">
              <CardHeader title="Advisory sources" subtitle={`${fInt(deps.packages)} package versions from ${fInt(deps.manifests.length)} manifest(s)`} />
              <div className="card-bd">
                <dl className="kv">
                  {deps.sources.map((s) => (
                    <div key={s.id}>
                      <dt>{s.name}</dt>
                      <dd className="flex flex-wrap items-center gap-1.5">
                        {sourceBadge(s)}
                        {s.fromCache > 0 && <span className="text-xs text-faint">{fInt(s.fromCache)} from cache</span>}
                        {s.staleSince && <Badge className="b-warn">cached answers from {s.staleSince.slice(0, 10)}</Badge>}
                        {s.message && s.status !== "ok" && <span className="text-xs text-muted">{s.message}</span>}
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt>Manifests</dt>
                    <dd className="mono text-xs">{deps.manifests.length ? deps.manifests.map((m) => `${m.path} (${m.packages})`).join(" · ") : "none found"}</dd>
                  </div>
                </dl>
                {(problems.length > 0 || notes.length > 0) && (
                  <ul className="mt-3 list-disc pl-[18px] text-xs text-muted">
                    {notes.map((d, i) => (
                      <li key={i} className="mb-1">
                        <TriangleAlert aria-hidden className="inline size-3 text-[color:var(--warning)]" /> {d.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="card mt">
              <CardHeader
                title={`${fInt(open.length)} known ${open.length === 1 ? "vulnerability" : "vulnerabilities"}`}
                subtitle={onlyPath ? <>in <span className="mono">{onlyPath}</span> · <Link href={projectHref(slug, "dependencies", { a: analysisParam })}>show all</Link></> : "Merged across the sources by CVE, GHSA and OSV ids"}
              />
              {vulnerabilities.length ? (
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Package</th>
                        <th>Vulnerability</th>
                        <th>Severity</th>
                        <th>Fixed in</th>
                        <th>Sources</th>
                      </tr>
                    </thead>
                    <tbody>
                      {open.map(row)}
                      {accepted.map(row)}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty icon={problems.length ? TriangleAlert : ShieldCheck} title={problems.length ? "No known vulnerabilities in what could be checked" : "No known vulnerabilities"}>
                  {problems.length ? "Some sources could not be reached: see above." : `None of the ${fInt(deps.packages)} package versions has a published vulnerability.`}
                </Empty>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
