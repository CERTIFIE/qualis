import type { Metadata } from "next";
import { CardGrid } from "@/components/shared/CardGrid";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { RuleEquivalents } from "@/components/rules/RuleEquivalents";
import { PageQuery } from "@/lib/page-query";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectLoader } from "@/lib/project-loader";
import type { RulePageProps } from "@/types/rule-page-props";
import { RuleDetails } from "./components/RuleDetails";
import { RuleExamples } from "./components/RuleExamples";
import { RuleHero } from "./components/RuleHero";
import { RuleIssues } from "./components/RuleIssues";
import { RuleNotActive } from "./components/RuleNotActive";
import { RuleParameters } from "./components/RuleParameters";
import { RuleReferences } from "./components/RuleReferences";
import { RuleSupersession } from "./components/RuleSupersession";
import { RuleText } from "./components/RuleText";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: RulePageProps): Promise<Metadata> {
  return { title: decodeURIComponent((await params).rule) };
}

export default async function RulePage({ params, searchParams }: RulePageProps) {
  const { t } = await CurrentI18n.read();
  const { project: rawSlug, rule: rawRule } = await params;
  const slug = decodeURIComponent(rawSlug);
  const id = decodeURIComponent(rawRule);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const rule = report.rules.find((r) => r.id === id);
  const ruleHref = (rid: string) => ProjectLinks.to(slug, `rules/${encodeURIComponent(rid)}`, { a: analysisParam });
  const supersededBy = report.rules.filter((r) => r.supersedes?.includes(id)).map((r) => r.id);
  const header = (
    <ProjectHeader project={project} analysis={analysis} report={report} active="rules" analysisParam={analysisParam} />
  );

  if (!rule) {
    return (
      <>
        {header}
        <RuleNotActive id={id} supersededBy={supersededBy} ruleHref={ruleHref} />
      </>
    );
  }

  const issues = report.issues.filter((i) => i.ruleId === rule.id);
  const issuesHref = ProjectLinks.to(slug, "issues", { a: analysisParam, rule: PageQuery.listValue([rule.id]) });

  return (
    <>
      {header}
      <PageWidth>
        <RuleHero
          rule={rule}
          issueCount={issues.length}
          rulesHref={ProjectLinks.to(slug, "rules", { a: analysisParam })}
          issuesHref={issuesHref}
        />

        <CardGrid columns="main-side" className="mt-3.5">
          <div className="grid min-w-0 content-start gap-3.5">
            <RuleText title={t("rule.description")} text={rule.description} />
            <RuleText title={t("rule.rationale")} text={rule.rationale} />
            <RuleText title={t("rule.exceptions")} text={rule.exceptions} />
            <RuleExamples rule={rule} />
            <RuleParameters rule={rule} />
            {issues.length > 0 && (
              <RuleIssues
                issues={issues}
                issuesHref={issuesHref}
                issueHref={(i) => ProjectLinks.to(slug, "file", { a: analysisParam, path: i.path, issue: i.id })}
              />
            )}
          </div>
          <div className="grid min-w-0 content-start gap-3.5">
            <RuleDetails rule={rule} />
            {rule.equivalents && Object.keys(rule.equivalents).length > 0 && (
              <RuleEquivalents equivalents={rule.equivalents} />
            )}
            {(rule.supersedes?.length || supersededBy.length > 0) && (
              <RuleSupersession supersedes={rule.supersedes ?? []} supersededBy={supersededBy} ruleHref={ruleHref} />
            )}
            <RuleReferences rule={rule} />
          </div>
        </CardGrid>
      </PageWidth>
    </>
  );
}
