import Link from "next/link";
import type { ActiveRule } from "@qualis/schema";
import { ChevronRight, Clock } from "@/components/icons";
import { TYPE_ICON } from "@/components/ui";
import { DocLink } from "@/components/common/DocLink";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { fDebt, fInt } from "@/lib/format";
import { projectHref } from "@/lib/project";
import { SEVERITY_LABEL } from "@/lib/vocab";

/** Header of a rule page: name, id, type, severity, effort, languages, tags and the link to its issues. */
export function RuleHero({ rule, slug, analysisParam, issueCount, issuesHref }: { rule: ActiveRule; slug: string; analysisParam: string | undefined; issueCount: number; issuesHref: string }) {
  const overridden = rule.severity !== rule.defaultSeverity;
  const Icon = TYPE_ICON[rule.type];

  return (
    <div className="card rule-hero">
      <div className="eyebrow">
        <Link href={projectHref(slug, "rules", { a: analysisParam })}>Rules</Link>
        <ChevronRight aria-hidden className="size-3" />
        <span>{rule.plugin}</span>
      </div>
      <div className="title-row">
        <div className="flex min-w-0 items-start gap-4">
          <span className="rule-ic">
            <Icon aria-hidden strokeWidth={1.75} className={`ty-${rule.type}`} />
          </span>
          <div className="min-w-0">
            <h1 className="title flex items-center gap-2.5">
              {rule.name}
              {!rule.external && <DocLink href={`/docs/rules/${encodeURIComponent(rule.plugin)}/${encodeURIComponent(rule.id.slice(rule.id.indexOf(":") + 1))}`} label="Documentation of this rule" />}
            </h1>
            <div className="chips">
              <span className="chip">
                <code>{rule.id}</code>
              </span>
              <TypeBadge type={rule.type} />
              <span className="chip">
                <SeverityBadge severity={rule.severity} />
                {overridden && <span className="text-faint">(default {SEVERITY_LABEL[rule.defaultSeverity]})</span>}
              </span>
              <span className="chip">
                <Clock aria-hidden strokeWidth={1.75} />
                {fDebt(rule.effortMinutes)} per issue
              </span>
              {rule.languages.map((l) => (
                <span key={l} className="chip">
                  {l}
                </span>
              ))}
              {rule.tags.map((t) => (
                <span key={t} className="chip">
                  #{t}
                </span>
              ))}
            </div>
          </div>
        </div>
        <Link className={`btn${issueCount ? " primary" : ""}`} href={issuesHref}>
          {fInt(issueCount)} issues in this project <ChevronRight aria-hidden />
        </Link>
      </div>
    </div>
  );
}
