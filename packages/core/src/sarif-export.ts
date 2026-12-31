import type { IssueType, Report, Severity } from "@qualis/schema";

type ReportRule = Report["rules"][number];
type ReportIssue = Report["issues"][number];

/** A rule as SARIF describes it. */
type SarifRule = ReturnType<SarifExport["describe"]>;

/**
 * Converts a report into SARIF 2.1.0 (issues and rules only). File URIs are relative to the root of the git work
 * tree, as code-scanning services expect, also when the project is a subfolder of the repository.
 */
export class SarifExport {
  private static readonly LEVEL: Readonly<Record<Severity, "error" | "warning" | "note">> = {
    blocker: "error",
    critical: "error",
    major: "warning",
    minor: "note",
    info: "note",
  };

  /**
   * CVSS-like score that GitHub code scanning uses to rank security alerts (`security-severity`, with the
   * `security` tag): critical from 9.0, high from 7.0, medium from 4.0. Hotspots are to review, so they rank lower.
   */
  private static readonly SECURITY_SEVERITY: Partial<Record<IssueType, Record<Severity, string>>> = {
    vulnerability: { blocker: "9.8", critical: "9.0", major: "7.0", minor: "4.0", info: "2.0" },
    "security-hotspot": { blocker: "6.5", critical: "6.0", major: "5.0", minor: "3.0", info: "1.0" },
  };

  /** Base of the artifact URIs: the root of the git work tree (or the project folder without git). */
  private static readonly SRCROOT = "%SRCROOT%";

  private readonly prefix: string;
  private readonly rules: SarifRule[];
  private readonly byId: Map<string, ReportRule>;

  private constructor(report: Report) {
    this.prefix = report.analysis.vcs?.projectPath ? `${report.analysis.vcs.projectPath}/` : "";
    this.rules = report.rules.map((rule) => this.describe(rule, rule.severity));
    this.byId = new Map(report.rules.map((r) => [r.id, r]));
  }

  static of(report: Report): object {
    const sarif = new SarifExport(report);
    const resultRules = report.issues.map((issue) => sarif.ruleIdOf(issue));
    const ruleIndex = new Map(sarif.rules.map((r, i) => [r.id, i]));
    const vcs = report.analysis.vcs;

    return {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: { driver: { name: "Qualis", version: report.tool.version, rules: sarif.rules } },
          automationDetails: { id: `qualis/${report.project.key}/${report.analysis.id}` },
          originalUriBaseIds: {
            [SarifExport.SRCROOT]: {
              description: { text: vcs ? "Root of the git work tree." : "Root of the analysed project." },
            },
          },
          ...(vcs?.revision && {
            versionControlProvenance: [
              { repositoryUri: ".", revisionId: vcs.revision, ...(vcs.branch && { branch: vcs.branch }) },
            ],
          }),
          results: report.issues.map((issue, i) => sarif.result(issue, resultRules[i] ?? issue.ruleId, ruleIndex)),
        },
      ],
    };
  }

  private uri(file: string): string {
    return encodeURI(this.prefix + file);
  }

  private describe(rule: ReportRule, severity: Severity, id = rule.id) {
    const securitySeverity = SarifExport.SECURITY_SEVERITY[rule.type]?.[severity];
    const tags = securitySeverity && !rule.tags.includes("security") ? [...rule.tags, "security"] : rule.tags;
    const references = rule.references.map((r) => `- ${r.title}: ${r.url}`).join("\n");

    return {
      id,
      name: rule.name,
      shortDescription: { text: rule.name },
      fullDescription: { text: rule.description },
      help: { text: `${rule.rationale}\n\nReferences:\n${references}` },
      helpUri: rule.references[0]?.url,
      defaultConfiguration: { level: SarifExport.LEVEL[severity] },
      properties: {
        tags,
        type: rule.type,
        severity,
        plugin: rule.plugin,
        ...(securitySeverity && { "security-severity": securitySeverity }),
      },
    };
  }

  /**
   * The SARIF rule of an issue. Code scanning ranks an alert by the security-severity of its rule: when an issue is
   * more (or less) severe than its rule (a critical CVE raised by the dependency rule), it gets a variant of the rule
   * with its own severity.
   */
  private ruleIdOf(issue: ReportIssue): string {
    const rule = this.byId.get(issue.ruleId);

    if (!rule || issue.severity === rule.severity || !SarifExport.SECURITY_SEVERITY[rule.type]) {
      return issue.ruleId;
    }

    const id = `${rule.id}/${issue.severity}`;

    if (!this.rules.some((r) => r.id === id)) {
      this.rules.push(this.describe(rule, issue.severity, id));
    }

    return id;
  }

  private result(issue: ReportIssue, ruleId: string, ruleIndex: Map<string, number>) {
    const location = { uri: this.uri(issue.path), uriBaseId: SarifExport.SRCROOT };
    const securitySeverity = SarifExport.SECURITY_SEVERITY[issue.type];

    return {
      ruleId,
      ruleIndex: ruleIndex.get(ruleId),
      level: SarifExport.LEVEL[issue.severity],
      message: { text: issue.message },
      locations: [{ physicalLocation: { artifactLocation: location, region: issue.range } }],
      ...(issue.secondaryLocations?.length && {
        relatedLocations: issue.secondaryLocations.map((l, id) => ({
          id,
          message: { text: l.message ?? "" },
          physicalLocation: { artifactLocation: { ...location }, region: l.range },
        })),
      }),
      partialFingerprints: { "qualis/v1": issue.id },
      properties: {
        severity: issue.severity,
        type: issue.type,
        isNew: issue.isNew,
        effortMinutes: issue.effortMinutes,
        ...(securitySeverity && { "security-severity": securitySeverity[issue.severity] }),
      },
    };
  }
}
