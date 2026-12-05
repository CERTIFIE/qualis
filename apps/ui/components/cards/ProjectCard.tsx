import { useTranslations } from "next-intl";
import Link from "next/link";
import { FavButton } from "@/components/favorites/FavButton";
import { Clock, FileUpload, FolderOpen, Folders, GitBranch, TriangleAlert } from "@/components/icons";
import { TrendChart } from "@/components/TrendChart";
import { Badge } from "@/components/common/Badge";
import { Empty } from "@/components/common/Empty";
import { StatusBadge } from "@/components/common/StatusBadge";
import { rich } from "@/i18n/rich";
import { fAgo, fInt } from "@/lib/format";
import { type ProjectView } from "@/lib/store";
import { StaleChip } from "./StaleChip";
import { SourceFoot } from "./SourceFoot";
import { Metrics } from "./Metrics";
import { solutionHref, initials } from "@/lib/cards";

/** A project; `inSolution` adds the "in <solution>" hint (a favorite shown on its own). */
export function ProjectCard({ p, inSolution }: { p: ProjectView; inSolution?: { id: string; name: string } | null }) {
  const t = useTranslations("cards.project");
  const tf = useTranslations("format");
  const a = p.analyses[0];
  const href = `/p/${encodeURIComponent(p.key)}`;
  const hint = inSolution ? (
    <Link className="in-sol" href={solutionHref(inSolution.id)} title={t("openSolution")}>
      <Folders aria-hidden />
      {t("inSolution", { name: inSolution.name })}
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
              <StatusBadge status="no-data" label={t("noAnalysis")} />
            </span>
          </div>
          {p.folderState === "missing" ? (
            <Empty icon={TriangleAlert} title={t("unreachableTitle")}>
              {t.rich("unreachable", { folder: p.folder ?? "", ...rich })}
            </Empty>
          ) : (
            <Empty icon={FolderOpen} title={t("noAnalysesTitle")}>
              {p.folder ? t.rich("noAnalysesFolder", { folder: p.folder, ...rich }) : t("noAnalysesUpload")}
            </Empty>
          )}
        </Link>
        {hint && <div className="px-5 pb-3">{hint}</div>}
        <FavButton kind="projects" id={p.key} name={p.name} />
        <div className="pcard-ft">
          <SourceFoot p={p} />
          {p.folder && <span>{t("reread")}</span>}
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
              {` · ${t("analyses", { count: p.analyses.length, value: fInt(p.analyses.length) })}`}
            </div>
          </div>
          <span className="flex flex-col items-end gap-1">
            <StatusBadge status={a.gate} />
            {!p.folder && (
              <Badge>
                <FileUpload aria-hidden />
                {t("uploaded")}
              </Badge>
            )}
          </span>
        </div>
        <Metrics coverage={a.coverage} issues={a.issues} duplication={a.duplication} ncloc={a.ncloc} ratings={a.ratings} coverageLabel={t("coverage", { value: String(a.coverage) })} />
      </Link>
      {hint && <div className="-mt-2 px-5 pb-3">{hint}</div>}
      <FavButton kind="projects" id={p.key} name={p.name} />
      {trend.length > 1 && (
        <div className="pcard-trend">
          <div className="label">{trend.length > 30 ? t("trendLatest") : t("trend", { count: trend.length })}</div>
          <TrendChart points={trend} format="int" label={t("trendLabel", { name: p.name })} better="lower" />
        </div>
      )}
      <div className="pcard-ft">
        <SourceFoot p={p} />
        <StaleChip folder={p.folder} branch={a.branch} revision={a.revision} />
        <span className="shrink-0 whitespace-nowrap" title={a.finishedAt}>
          <Clock aria-hidden />
          {fAgo(a.finishedAt, tf)}
        </span>
      </div>
    </div>
  );
}
