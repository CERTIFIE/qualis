import type { DependencyReport, Diagnostic } from "@qualis/schema";
import { useTranslations } from "next-intl";
import { TriangleAlert } from "@/components/icons";
import { Badge } from "@/components/common/Badge";
import { CardHeader } from "@/components/common/CardHeader";
import { fInt } from "@/lib/format";
import { SourceBadge } from "./SourceBadge";

/** The advisory sources asked, what each answered, the manifests read and the dependency notes of the analysis. */
export function SourcesCard({ deps, problems, notes }: { deps: DependencyReport; problems: number; notes: Diagnostic[] }) {
  const t = useTranslations("dependencies.sources");

  return (
    <div className="card">
      <CardHeader title={t("title")} subtitle={t("subtitle", { packages: fInt(deps.packages), manifests: deps.manifests.length })} />
      <div className="card-bd">
        <dl className="kv">
          {deps.sources.map((s) => (
            <div key={s.id}>
              <dt>{s.name}</dt>
              <dd className="flex flex-wrap items-center gap-1.5">
                <SourceBadge source={s} />
                {s.fromCache > 0 && <span className="text-xs text-faint">{t("fromCache", { count: fInt(s.fromCache) })}</span>}
                {s.staleSince && <Badge className="b-warn">{t("staleSince", { date: s.staleSince.slice(0, 10) })}</Badge>}
                {s.message && s.status !== "ok" && <span className="text-xs text-muted">{s.message}</span>}
              </dd>
            </div>
          ))}
          <div>
            <dt>{t("manifests")}</dt>
            <dd className="mono text-xs">{deps.manifests.length ? deps.manifests.map((m) => `${m.path} (${m.packages})`).join(" · ") : t("noManifests")}</dd>
          </div>
        </dl>
        {(problems > 0 || notes.length > 0) && (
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
  );
}
