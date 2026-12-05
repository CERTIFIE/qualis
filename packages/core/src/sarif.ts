import type { IssueType, Report, Severity } from "@qualis/schema";

const LEVEL: Record<Severity, "error" | "warning" | "note"> = {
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
const SECURITY_SEVERITY: Partial<Record<IssueType, Record<Severity, string>>> = {
  vulnerability: { blocker: "9.8", critical: "9.0", major: "7.0", minor: "4.0", info: "2.0" },
  "security-hotspot": { blocker: "6.5", critical: "6.0", major: "5.0", minor: "3.0", info: "1.0" },
};

/** Base of the artifact URIs: the root of the git work tree (or the project folder without git). */
const SRCROOT = "%SRCROOT%";

/**
 * Converts a report into SARIF 2.1.0 (issues and rules only). File URIs are relative to the root of the git work
 * tree, as code-scanning services expect, also when the project is a subfolder of the repository.
 */
export function toSarif(report: Report): object {
  const prefix = report.analysis.vcs?.projectPath ? `${report.analysis.vcs.projectPath}/` : "";
  const uri = (file: string) => encodeURI(prefix + file);
  const describe = (rule: Report["rules"][number], severity: Severity, id = rule.id) => {
    const securitySeverity = SECURITY_SEVERITY[rule.type]?.[severity];
    const tags = securitySeverity && !rule.tags.includes("security") ? [...rule.tags, "security"] : rule.tags;

    return {
      id,
      name: rule.name,
      shortDescription: { text: rule.name },
      fullDescription: { text: rule.description },
      help: {
        text: `${rule.rationale}\n\nReferences:\n${rule.references.map((r) => `- ${r.title}: ${r.url}`).join("\n")}`,
      },
      helpUri: rule.references[0]?.url,
      defaultConfiguration: { level: LEVEL[severity] },
      properties: {
        tags,
        type: rule.type,
        severity,
        plugin: rule.plugin,
        ...(securitySeverity && { "security-severity": securitySeverity }),
      },
    };
  };
  const rules = report.rules.map((rule) => describe(rule, rule.severity));
  // Code scanning ranks an alert by the security-severity of its rule. When an issue is more (or less) severe than
  // its rule (a critical CVE raised by the dependency rule), it gets a variant of the rule with its own severity.
  const byId = new Map(report.rules.map((r) => [r.id, r]));
  const sarifRuleId = (issue: Report["issues"][number]) => {
    const rule = byId.get(issue.ruleId);

    if (!rule || issue.severity === rule.severity || !SECURITY_SEVERITY[rule.type]) {
      return issue.ruleId;
    }

    const id = `${rule.id}/${issue.severity}`;

    if (!rules.some((r) => r.id === id)) {
      rules.push(describe(rule, issue.severity, id));
    }

    return id;
  };
  const resultRules = report.issues.map(sarifRuleId);
  const ruleIndex = new Map(rules.map((r, i) => [r.id, i]));

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "Qualis",
            version: report.tool.version,
            rules,
          },
        },
        automationDetails: { id: `qualis/${report.project.key}/${report.analysis.id}` },
        originalUriBaseIds: {
          [SRCROOT]: { description: { text: report.analysis.vcs ? "Root of the git work tree." : "Root of the analysed project." } },
        },
        ...(report.analysis.vcs?.revision && {
          versionControlProvenance: [
            {
              repositoryUri: ".",
              revisionId: report.analysis.vcs.revision,
              ...(report.analysis.vcs.branch && { branch: report.analysis.vcs.branch }),
            },
          ],
        }),
        results: report.issues.map((issue, i) => ({
          ruleId: resultRules[i],
          ruleIndex: ruleIndex.get(resultRules[i]!),
          level: LEVEL[issue.severity],
          message: { text: issue.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: uri(issue.path), uriBaseId: SRCROOT },
                region: issue.range,
              },
            },
          ],
          ...(issue.secondaryLocations?.length && {
            relatedLocations: issue.secondaryLocations.map((l, id) => ({
              id,
              message: { text: l.message ?? "" },
              physicalLocation: { artifactLocation: { uri: uri(issue.path), uriBaseId: SRCROOT }, region: l.range },
            })),
          }),
          partialFingerprints: { "qualis/v1": issue.id },
          properties: {
            severity: issue.severity,
            type: issue.type,
            isNew: issue.isNew,
            effortMinutes: issue.effortMinutes,
            ...(SECURITY_SEVERITY[issue.type] && { "security-severity": SECURITY_SEVERITY[issue.type]![issue.severity] }),
          },
        })),
      },
    ],
  };
}
