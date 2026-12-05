import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, CircleCheck, CircleMinus, CircleX, Clock, Folder, Folders, History, Layers } from "@/components/icons";
import { FavButton } from "@/components/favorites/FavButton";
import { HeaderField } from "@/components/common/HeaderField";
import { SolutionMenu } from "@/components/solutions/SolutionMenu";
import { fDate } from "@/lib/format";
import type { SolutionMetrics } from "@/lib/solutions";
import type { SolutionView } from "@/lib/store";

/** Header of a solution: name, folder, counts, menu, the summary of the quality gates and the failing projects. */
export function SolutionHeader({ solution, m }: { solution: SolutionView; m: SolutionMetrics }) {
  const t = useTranslations("solution.header");
  const locale = useLocale();
  const failing = m.gate.failed;
  const GateIcon = m.gate.status === "failed" ? CircleX : m.gate.status === "passed" ? CircleCheck : CircleMinus;

  return (
    <section className="band">
      <div className="wrap">
        <div className="page-hd">
          <div className="eyebrow">
            <Link href="/">{t("projects")}</Link>
            <ChevronRight aria-hidden className="size-3" />
            <span className="normal-case tracking-normal text-fg">{solution.name}</span>
          </div>
          <div className="title-row">
            <div className="min-w-0">
              <h1 className="title flex items-center gap-2.5">
                {solution.name}
                <FavButton kind="solutions" id={solution.id} name={solution.name} inline />
              </h1>
              <div className="chips">
                {solution.folder ? (
                  <span className="chip" title={t("foundUnder", { folder: solution.folder })}>
                    <Folder aria-hidden />
                    <code>{solution.folder}</code>
                  </span>
                ) : (
                  <span className="chip">
                    <Folders aria-hidden />
                    {t("manual")}
                  </span>
                )}
                <span className="chip">
                  <Layers aria-hidden />
                  {t("projectCount", { count: m.projects })}
                </span>
                <span className="chip">
                  <History aria-hidden />
                  {t("analyses", { count: m.analyses })}
                </span>
                {m.latest && (
                  <span className="chip">
                    <Clock aria-hidden />
                    {t("latest", { date: fDate(m.latest, locale) })}
                  </span>
                )}
              </div>
            </div>
            <div className="hd-actions">
              <div className="hd-pair">
                <SolutionMenu id={solution.id} name={solution.name} folder={solution.folder} projects={m.projects} />
              </div>
              <HeaderField label={t("gates")}>
                <span className={`gate ${m.gate.status === "failed" ? "fail" : m.gate.status === "passed" ? "ok" : "none"}`}>
                  <GateIcon aria-hidden strokeWidth={1.75} />
                  {m.gate.status === "none" ? t("noAnalysis") : failing.length ? t("failingCount", { failed: failing.length, total: m.gate.analysed }) : t("allPassed", { count: m.gate.analysed })}
                </span>
              </HeaderField>
            </div>
          </div>
          {failing.length > 0 && (
            <div className="sub flex flex-wrap items-center gap-1.5 text-danger">
              <CircleX aria-hidden className="size-3.5" />
              <span>
                {t("failing")}{" "}
                {failing.map((f, i) => (
                  <span key={f.key}>
                    {i > 0 && ", "}
                    <b className="font-medium">{f.name}</b>
                  </span>
                ))}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
