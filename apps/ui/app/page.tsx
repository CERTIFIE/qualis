import { getLocale, getTranslations } from "next-intl/server";
import { CircleX, Clock, Folder, History, Layers, TriangleAlert } from "@/components/icons";
import { AnalyzeSnippet } from "@/components/AnalyzeSnippet";
import { ProjectCard } from "@/components/cards/ProjectCard";
import { SolutionCard } from "@/components/cards/SolutionCard";
import { ImportButton } from "@/components/dialogs/ImportButton";
import { ReadButton } from "@/components/dialogs/ReadButton";
import { ProjectsBrowser } from "@/components/favorites/ProjectsBrowser";
import { NewSolutionButton } from "@/components/solutions/NewSolutionButton";
import { Badge } from "@/components/common/Badge";
import { Empty } from "@/components/common/Empty";
import { Note } from "@/components/common/Note";
import { Tile } from "@/components/common/Tile";
import { rich } from "@/i18n/rich";
import { store } from "@/lib/data";
import { fDay, fInt } from "@/lib/format";
import { analysesOverTime } from "@/lib/trend";
import { translateMessage } from "@/i18n/server-message";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const t = await getTranslations("home");
  const ts = await getTranslations("server");
  const locale = await getLocale();
  const snapshot = await store().scan();
  const text = (q ?? "").toLowerCase();
  const all = snapshot.projects;
  const matches = (p: { name: string; key: string }) => !text || p.name.toLowerCase().includes(text) || p.key.toLowerCase().includes(text);
  const projects = all.filter(matches);
  // A solution matches by its name or by one of its projects.
  const solutions = snapshot.solutions.filter((s) => !text || s.name.toLowerCase().includes(text) || projects.some((p) => s.projects.includes(p.key)));
  const analysed = all.filter((p) => p.analyses.length);
  const failing = analysed.filter((p) => p.analyses[0]!.gate === "failed");
  const totalAnalyses = all.reduce((a, p) => a + p.analyses.length, 0);
  const latest = analysed.map((p) => ({ p, a: p.analyses[0]! })).sort((x, y) => y.a.finishedAt.localeCompare(x.a.finishedAt))[0];
  // One point per analysis (running total), so analyses of the same day are not merged into one.
  const analysesTrend = analysesOverTime(all.flatMap((p) => p.analyses.map((a) => a.finishedAt)));
  const diagnostics = all.flatMap((p) => p.diagnostics.map((d) => ({ ...d, project: p.name })));
  const actions = (
    <div className="flex flex-wrap gap-1.5">
      <ImportButton primary />
      <ReadButton primary />
      <NewSolutionButton />
    </div>
  );

  return (
    <>
      <section className="band">
        <div className="wrap">
          <div className="page-hd">
            <div className="eyebrow">Qualis</div>
            <div className="title-row">
              <div>
                <h1 className="title">{t("title")}</h1>
                <div className="sub">
                  {all.length ? t("subtitle") : t("empty")}
                </div>
              </div>
              {actions}
            </div>
          </div>
        </div>
      </section>
      <div className="wrap">
        {all.length === 0 ? (
          <div className="card">
            <Empty icon={Folder} title={t("firstTitle")}>
              {t.rich("first", rich)}
            </Empty>
            <div className="flex justify-center gap-2 px-5 pb-5">{actions}</div>
            <div className="mx-auto max-w-[640px] px-5 pb-6">
              <AnalyzeSnippet />
            </div>
          </div>
        ) : (
          <>
            <div className="cards g4">
              <Tile icon={Layers} label={t("projects")} value={fInt(all.length)} sub={t("projectsSub", { solutions: snapshot.solutions.length, folders: all.filter((p) => p.folder).length, uploaded: all.filter((p) => !p.folder).length })} />
              <Tile icon={CircleX} label={t("failing")} value={fInt(failing.length)} sub={failing.map((p) => p.name).join(", ") || t("none")} />
              <Tile icon={History} label={t("analyses")} value={fInt(totalAnalyses)} sub={t("analysesSub")} trend={analysesTrend} trendFormat="count" />
              <Tile icon={Clock} label={t("latest")} value={latest ? fDay(latest.a.finishedAt, locale) : "—"} sub={latest ? `${latest.p.name}${latest.a.branch ? ` · ${latest.a.branch}` : ""}` : t("noneYet")} />
            </div>
            {diagnostics.length > 0 && (
              <details className="mt">
                <summary className="inline-flex cursor-pointer items-center gap-2">
                  <Badge className="b-warn">
                    <TriangleAlert aria-hidden />
                    {t("problems", { count: diagnostics.length })}
                  </Badge>
                  <span className="text-xs text-faint">{t("unreadable")}</span>
                </summary>
                <ul className="mt-2 grid gap-1 text-xs text-muted">
                  {diagnostics.map((d) => (
                    <li key={d.file}>
                      <b className="font-medium text-fg">{d.project}</b> · <code className="mono">{d.file}</code> — {translateMessage(ts, d.message)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {projects.length || solutions.length ? (
              <>
                {text && <div className="mt-6 text-xs text-faint">{t("matching", { count: projects.length, query: q ?? "" })}</div>}
                <ProjectsBrowser
                  solutions={solutions.map((s) => ({ id: s.id, projects: s.projects, latest: s.latest }))}
                  projects={projects.map((p) => ({ key: p.key, latest: p.analyses[0]?.finishedAt ?? null }))}
                  solutionCards={Object.fromEntries(solutions.map((s) => [s.id, <SolutionCard key={s.id} solution={s} projects={all} />]))}
                  projectCards={Object.fromEntries(projects.filter((p) => !p.solution).map((p) => [p.key, <ProjectCard key={p.key} p={p} />]))}
                  flatCards={Object.fromEntries(projects.filter((p) => p.solution).map((p) => [p.key, <ProjectCard key={p.key} p={p} inSolution={p.solution} />]))}
                />
              </>
            ) : (
              <div className="card mt-8">
                <Note>{t("noMatch", { query: q ?? "" })}</Note>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
