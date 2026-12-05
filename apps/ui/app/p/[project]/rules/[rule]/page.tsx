import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyProject } from "@/components/EmptyProject";
import { ProjectHeader } from "@/components/ProjectHeader";
import { RuleDetails } from "@/components/rule/RuleDetails";
import { RuleHero } from "@/components/rule/RuleHero";
import { RuleIssues } from "@/components/rule/RuleIssues";
import { RuleNotActive } from "@/components/rule/RuleNotActive";
import { RuleParameters } from "@/components/rule/RuleParameters";
import { RuleSupersession } from "@/components/rule/RuleSupersession";
import { CodeExamples } from "@/components/CodeExamples";
import { References } from "@/components/References";
import { CardHeader } from "@/components/common/CardHeader";
import { RichText } from "@/components/common/RichText";
import { loadProject, projectHref, type SearchParams } from "@/lib/project";

type Props = { params: Promise<{ project: string; rule: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).rule) };
}

export default async function RulePage({ params, searchParams }: Props) {
  const { project: rawSlug, rule: rawRule } = await params;
  const slug = decodeURIComponent(rawSlug);
  const id = decodeURIComponent(rawRule);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const rule = report.rules.find((r) => r.id === id);
  const ruleHref = (rid: string) => projectHref(slug, "rules/" + encodeURIComponent(rid), { a: analysisParam });
  const supersededBy = report.rules.filter((r) => r.supersedes?.includes(id)).map((r) => r.id);
  const header = <ProjectHeader project={project} analysis={analysis} report={report} active="rules" analysisParam={analysisParam} />;

  if (!rule) {
    return (
      <>
        {header}
        <div className="wrap">
          <RuleNotActive id={id} supersededBy={supersededBy} ruleHref={ruleHref} />
        </div>
      </>
    );
  }

  const t = await getTranslations("rule");
  const issues = report.issues.filter((i) => i.ruleId === rule.id);
  const issuesHref = `${projectHref(slug, "issues", { a: analysisParam })}${analysisParam ? "&" : "?"}rule=${encodeURIComponent(rule.id)}`;

  return (
    <>
      {header}
      <div className="wrap">
        <RuleHero rule={rule} slug={slug} analysisParam={analysisParam} issueCount={issues.length} issuesHref={issuesHref} />

        <div className="cards mt lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid min-w-0 content-start gap-3.5">
            <div className="card">
              <CardHeader title={t("description")} />
              <div className="card-bd prose">
                <RichText text={rule.description} />
              </div>
            </div>
            <div className="card">
              <CardHeader title={t("rationale")} />
              <div className="card-bd prose">
                <RichText text={rule.rationale} />
              </div>
            </div>
            {rule.exceptions && (
              <div className="card">
                <CardHeader title={t("exceptions")} />
                <div className="card-bd prose">
                  <RichText text={rule.exceptions} />
                </div>
              </div>
            )}
            <div className="card">
              <CardHeader title={t("examples")} />
              <div className="card-bd">
                {rule.noncompliantExample || rule.compliantExample ? (
                  <CodeExamples rule={rule} />
                ) : (
                  <div className="text-[13px] text-faint">{t("noExamples")}{rule.references.length > 0 && ` ${t("seeReferences")}`}</div>
                )}
              </div>
            </div>
            <RuleParameters rule={rule} />
            <RuleIssues rule={rule} issues={issues} slug={slug} analysisParam={analysisParam} issuesHref={issuesHref} />
          </div>
          <div className="grid min-w-0 content-start gap-3.5">
            <RuleDetails rule={rule} />
            <RuleSupersession rule={rule} supersededBy={supersededBy} ruleHref={ruleHref} />
            <div className="card">
              <CardHeader title={t("references")} action={<span className="text-xs text-faint">{rule.references.length}</span>} />
              <div className="card-bd">
                <References references={rule.references} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
