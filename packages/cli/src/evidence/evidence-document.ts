import { SEVERITIES, type Issue, type QualityGateConditionResult, type Report } from "@qualis/schema";
import { MeasureText } from "../report/measure-text.js";
import { ComplianceMap } from "./compliance-map.js";
import { EvidenceAssessment } from "./evidence-assessment.js";
import type { Evidence } from "./evidence.js";
import type { TemplateData } from "./html-template.js";
import { RebuildCost } from "./rebuild-cost.js";

/** The optional parts of the document: every issue, and the rebuilding cost at a daily rate in dollars. */
export type DocumentParts = { allIssues: boolean; dayRate: number | null };

/** The fields the template of the compliance evidence can use (docs/content/compliance-evidence.md lists them). */
export class EvidenceDocument {
  private static readonly MAX_FINDINGS = 10;
  private static readonly MAX_VULNERABILITIES = 15;
  private static readonly STATUS_LABEL = { evidence: "Evidence", partial: "Partial evidence", none: "No evidence" };

  private constructor(private readonly report: Report) {}

  /** The data of a report. */
  static data(report: Report, parts: DocumentParts): TemplateData {
    return new EvidenceDocument(report).data(parts);
  }

  private data({ allIssues, dayRate }: DocumentParts): TemplateData {
    const { project, tool, fingerprint, qualityGate, analysis } = this.report;

    return {
      project: { name: project.name, key: project.key },
      tool: { name: "Qualis", version: tool.version, url: "https://certifie.github.io/qualis/" },
      analysis: { id: analysis.id, date: EvidenceDocument.date(analysis.finishedAt), ...this.commit() },
      fingerprint: { algorithm: "SHA-256", canonicalization: "RFC 8785", value: fingerprint?.value ?? "" },
      gate: {
        name: qualityGate.name,
        status: qualityGate.status,
        conditions: qualityGate.conditions.map((c) => EvidenceDocument.condition(c)),
      },
      measures: this.measures(),
      frameworks: this.frameworks(),
      frameworksCheckedOn: ComplianceMap.CHECKED_ON,
      vulnerabilities: this.vulnerabilities(),
      findings: this.findings(),
      limits: this.limits(),
      estimate: dayRate === null ? null : this.estimate(dayRate),
      annex: allIssues ? { total: this.report.issues.length, issues: this.sorted().map(EvidenceDocument.issue) } : null,
    };
  }

  /** The commit the analysis is about, and whether the files were exactly those of the commit. */
  private commit(): TemplateData {
    const vcs = this.report.analysis.vcs;

    return {
      commit: vcs?.revision ?? null,
      branch: vcs?.branch ?? null,
      changed: Boolean(vcs?.revision && vcs.dirty),
    };
  }

  private measures(): TemplateData {
    const m = this.report.measures.overall;

    return {
      security: m.ratings.security,
      reliability: m.ratings.reliability,
      maintainability: m.ratings.maintainability,
      files: m.files,
      ncloc: EvidenceDocument.number(m.ncloc),
      vulnerabilities: m.issues.vulnerabilities,
      hotspots: m.issues.securityHotspots,
      bugs: m.issues.bugs,
      codeSmells: m.issues.codeSmells,
      coverage: MeasureText.percent(m.coverage?.coverage),
      duplication: MeasureText.percent(m.duplication.duplicatedLinesDensity),
      tests: m.tests ? `${m.tests.passed} of ${m.tests.total} passed` : "–",
    };
  }

  private frameworks(): TemplateData[] {
    const assessed = EvidenceAssessment.of(this.report);

    return ComplianceMap.FRAMEWORKS.map((f) => ({
      name: f.name,
      source: f.source,
      url: f.url,
      appliesTo: f.appliesTo,
      requirements: f.requirements.map(({ id, topic, kind }) => ({
        id,
        topic,
        ...EvidenceDocument.evidence(assessed[kind]),
      })),
    }));
  }

  private vulnerabilities(): TemplateData {
    const all = this.report.dependencies?.vulnerabilities ?? [];
    const open = all.filter((v) => !v.ignored);

    return {
      checked: EvidenceAssessment.checkedPackages(this.report),
      total: open.length,
      open: open.slice(0, EvidenceDocument.MAX_VULNERABILITIES).map((v) => ({
        id: v.aliases.find((a) => a.startsWith("CVE-")) ?? v.id,
        package: v.package,
        version: v.version,
        severity: v.severity,
        fixed: v.fixedVersion ?? "–",
      })),
      more: Math.max(0, open.length - EvidenceDocument.MAX_VULNERABILITIES) || null,
      accepted: all.flatMap((v) =>
        v.ignored
          ? [
              {
                id: v.id,
                package: v.package,
                version: v.version,
                reason: v.ignored.reason,
                until: v.ignored.until ?? "–",
              },
            ]
          : [],
      ),
    };
  }

  /** The most severe issues of security and reliability; the dependencies have their own table. */
  private findings(): TemplateData {
    const found = this.sorted().filter((i) => i.type !== "code-smell" && !i.ruleId.startsWith("dependencies:"));

    return {
      total: found.length,
      issues: found.slice(0, EvidenceDocument.MAX_FINDINGS).map(EvidenceDocument.issue),
      more: Math.max(0, found.length - EvidenceDocument.MAX_FINDINGS) || null,
    };
  }

  /** The rebuilding cost with its parameters, beside the work the git history shows. */
  private estimate(dayRate: number): TemplateData {
    const cost = RebuildCost.of(this.report, dayRate);
    const history = this.report.analysis.vcs?.history;

    return {
      dayRate: EvidenceDocument.number(dayRate),
      model: {
        a: RebuildCost.A,
        b: RebuildCost.B,
        exponent: RebuildCost.EXPONENT.toFixed(4),
        scaleFactors: Object.entries(RebuildCost.SCALE_FACTORS)
          .map(([name, value]) => `${name} ${value}`)
          .join(", "),
        daysPerMonth: RebuildCost.DAYS_PER_MONTH,
      },
      range: cost && { low: EvidenceDocument.effort(cost.low), high: EvidenceDocument.effort(cost.high) },
      history: history
        ? {
            commits: EvidenceDocument.number(history.commits),
            authors: history.authors,
            days: EvidenceDocument.number(history.authorDays),
            cost: EvidenceDocument.number(Math.round(history.authorDays * dayRate)),
            first: history.firstDay,
            last: history.lastDay,
          }
        : null,
    };
  }

  /** What the analysis itself says it could not do. */
  private limits(): TemplateData[] {
    return this.report.diagnostics
      .filter((d) => d.level !== "info")
      .map((d) => ({ text: d.path ? `${d.path}: ${d.message}` : d.message }));
  }

  private sorted(): Issue[] {
    return this.report.issues.toSorted((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  }

  private static issue(this: void, i: Issue): TemplateData {
    return {
      severity: i.severity,
      type: i.type,
      message: i.message,
      place: `${i.path}:${i.range.startLine}`,
      rule: i.ruleId,
    };
  }

  private static effort(effort: { size: number; personMonths: number; days: number; cost: number }): TemplateData {
    return {
      size: EvidenceDocument.number(effort.size),
      personMonths: effort.personMonths.toFixed(1),
      days: EvidenceDocument.number(effort.days),
      cost: EvidenceDocument.number(effort.cost),
    };
  }

  private static number(value: number): string {
    return value.toLocaleString("en-US");
  }

  private static evidence({ status, text }: Evidence): TemplateData {
    return { status, statusLabel: EvidenceDocument.STATUS_LABEL[status], text };
  }

  private static condition(c: QualityGateConditionResult): TemplateData {
    return {
      metric: c.metric,
      scope: c.scope === "new" ? "new code" : "overall",
      limit: `${c.operator === "gt" ? "above" : "below"} ${c.threshold}`,
      actual: c.actual ?? "no data",
      status: c.status,
    };
  }

  private static date(iso: string): string {
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
  }
}
