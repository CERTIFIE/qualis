import Link from "next/link";
import { FavButton } from "@/components/favorites/FavButton";
import { Clock, FileUpload, FolderOpen, Folders, GitBranch, TriangleAlert } from "@/components/icons";
import { TrendChart } from "@/components/TrendChart";
import { Badge } from "@/components/common/Badge";
import { Empty } from "@/components/common/Empty";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fAgo, fInt } from "@/lib/format";
import { type ProjectView } from "@/lib/store";
import { StaleChip } from "./StaleChip";
import { SourceFoot } from "./SourceFoot";
import { Metrics } from "./Metrics";
import { solutionHref, initials } from "@/lib/cards";

/** A project; `inSolution` adds the "in <solution>" hint (a favorite shown on its own). */
export function ProjectCard({ p, inSolution }: { p: ProjectView; inSolution?: { id: string; name: string } | null }) {
  const a = p.analyses[0];
  const href = `/p/${encodeURIComponent(p.key)}`;
  const hint = inSolution ? (
    <Link className="in-sol" href={solutionHref(inSolution.id)} title="Open the solution">
      <Folders aria-hidden />
      in {inSolution.name}
    </Link>
  ) : null;

  if (!a) {
    return (
      <div className="card pcard ghost">
        <Link href={href} className="pcard-main">
          <div className="pcard-hd">
            <span className="avatar">{initials(p.name)}</span>
            <div className="min-w-0 flex-1">
              <div className="nm">{p.name}</div>
              <div className="key">{p.key}</div>
            </div>
            <span className="flex flex-col items-end gap-1">
              <StatusBadge status="no-data" label="No analysis" />
            </span>
          </div>
          {p.folderState === "missing" ? (
            <Empty icon={TriangleAlert} title="Folder not reachable">
              <code>{p.folder}</code> was moved, deleted or is not mounted.
            </Empty>
          ) : (
            <Empty icon={FolderOpen} title="No analyses yet">
              {p.folder ? (
                <>
                  <code>{p.folder}/.qualis</code> has no report.json yet. Run <code>qualis analyze</code> in the project.
                </>
              ) : (
                "Add an analysis with Read analysis."
              )}
            </Empty>
          )}
        </Link>
        {hint && <div className="px-5 pb-3">{hint}</div>}
        <FavButton kind="projects" id={p.key} name={p.name} />
        <div className="pcard-ft">
          <SourceFoot p={p} />
          {p.folder && <span>Re-read on every visit</span>}
        </div>
      </div>
    );
  }

  const trend = [...p.analyses].reverse().map((x) => ({ date: x.finishedAt, value: x.issues, failed: x.gate === "failed" }));

  return (
    <div className="card pcard">
      <Link href={href} className="pcard-main">
        <div className="pcard-hd">
          <span className="avatar">{initials(p.name)}</span>
          <div className="min-w-0 flex-1">
            <div className="nm">{p.name}</div>
            <div className="key">
              {p.key}
              {a.branch && (
                <>
                  {" · "}
                  <GitBranch aria-hidden />
                  {a.branch}
                </>
              )}
              {` · ${fInt(p.analyses.length)} ${p.analyses.length === 1 ? "analysis" : "analyses"}`}
            </div>
          </div>
          <span className="flex flex-col items-end gap-1">
            <StatusBadge status={a.gate} />
            {!p.folder && (
              <Badge>
                <FileUpload aria-hidden />
                Uploaded
              </Badge>
            )}
          </span>
        </div>
        <Metrics coverage={a.coverage} issues={a.issues} duplication={a.duplication} ncloc={a.ncloc} ratings={a.ratings} coverageLabel={`Coverage ${a.coverage}%`} />
      </Link>
      {hint && <div className="-mt-2 px-5 pb-3">{hint}</div>}
      <FavButton kind="projects" id={p.key} name={p.name} />
      {trend.length > 1 && (
        <div className="pcard-trend">
          <div className="label">Issues · {trend.length > 30 ? "latest 30" : `${trend.length}`} analyses</div>
          <TrendChart points={trend} format="int" label={`${p.name} issues`} better="lower" />
        </div>
      )}
      <div className="pcard-ft">
        <SourceFoot p={p} />
        <StaleChip folder={p.folder} branch={a.branch} revision={a.revision} />
        <span className="shrink-0 whitespace-nowrap" title={a.finishedAt}>
          <Clock aria-hidden />
          {fAgo(a.finishedAt)}
        </span>
      </div>
    </div>
  );
}
