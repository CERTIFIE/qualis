import type { ActiveRule, IssueType, PluginIssue, RuleScope, Severity } from "@qualis/schema";
import { findProjectErrorLogs, isProjectFile, newerThan, projectOwner } from "../dotnet.js";
import { importExternalIssues, maxLevel, type ExternalLevel, type ExternalReportInput, type ExternalRuleInfo } from "../external.js";
import { matcher } from "../files.js";
import { defaultScope } from "../rules.js";
import { globReports, type RunContext } from "./context.js";
import type { PluginRun } from "./plugins.js";

export interface ExternalIssues {
  /** Imported issues per file. */
  issues: Map<string, PluginIssue[]>;
  /** The reports read. */
  files: string[];
}

/**
 * Imports the reports of other linters and analysers, and the .NET build error logs (each project's log only speaks
 * for the files of that project). Their rules join the active rules, with the `rules` settings applied.
 */
export async function importExternal(ctx: RunContext, run: PluginRun): Promise<ExternalIssues> {
  const { config, baseDir, diag } = ctx;
  const { rules, ruleExcluded, results } = run;
  const configuredReports = await globReports(config.externalIssues.reports, baseDir, ctx.outsideReport);

  if (config.externalIssues.reports.length > 0 && configuredReports.length === 0) {
    diag("warning", "core", `No external issue report matches ${config.externalIssues.reports.join(", ")}`);
  }

  const projects = config.externalIssues.dotnetErrorLogs ? run.discovered.map((f) => f.path).filter(isProjectFile) : [];
  const errorLogs = projects.length > 0 ? await findProjectErrorLogs(baseDir, projects) : [];
  const ownerOf = projectOwner(projects);
  const errorLogFiles = new Set(errorLogs.map((l) => l.file));
  const inputs: ExternalReportInput[] = [
    ...configuredReports.filter((f) => !errorLogFiles.has(f)).map((file) => ({ file })),
    ...errorLogs.map((l) => ({ file: l.file, compilerOnly: true, accept: (p: string) => ownerOf(p) === l.project })),
  ];

  for (const log of errorLogs) {
    const sources = results.filter((r) => ownerOf(r.file.path) === log.project).map((r) => r.file.absolutePath);
    const newer = await newerThan(log.file, sources);

    diag("info", "core", `Build error log of ${log.project}: ${ctx.reportName(log.file)}`);

    if (newer > 0) {
      diag("warning", "core", `${ctx.reportName(log.file)} is older than ${newer} source file(s) of ${log.project}: rebuild the project to refresh it`);
    }
  }

  const issues = new Map<string, PluginIssue[]>();

  if (inputs.length === 0) {
    return { issues, files: [] };
  }

  const imported = await importExternalIssues(inputs, baseDir);

  for (const w of imported.warnings) {
    diag("warning", "core", w);
  }

  const analyzedFiles = new Map(results.map((r) => [r.file.path, r]));
  const levels = new Map<string, ExternalLevel>();
  const languages = new Map<string, Set<string>>();
  let notAnalyzed = 0;
  let pastEnd = 0;

  for (const finding of imported.findings) {
    const target = analyzedFiles.get(finding.path);

    if (!target) {
      notAnalyzed++;
      continue;
    }

    if (finding.range.startLine > target.content.split("\n").length) {
      pastEnd++;
      continue;
    }

    levels.set(finding.id, maxLevel(levels.get(finding.id) ?? "none", finding.level));
    languages.set(finding.id, (languages.get(finding.id) ?? new Set()).add(target.file.language));
    const list = issues.get(finding.path) ?? [];

    list.push({ ruleId: finding.id, message: finding.message, range: finding.range });
    issues.set(finding.path, list);
  }

  for (const info of imported.rules.values()) {
    const level = levels.get(info.id);

    if (level === undefined) {
      continue;
    }

    const rule = configuredRule(ctx, externalRule(info, level, [...languages.get(info.id)!].sort(), config.externalIssues), ruleExcluded);

    if (rule) {
      rules.active.set(info.id, rule);
    }
  }

  if (notAnalyzed > 0) {
    diag("info", "core", `${notAnalyzed} external issue(s) on files that are not analysed were ignored`);
  }

  if (imported.otherProject > 0) {
    diag("info", "core", `${imported.otherProject} issue(s) of build error logs on files of other projects were ignored`);
  }

  if (imported.outside > 0) {
    diag("info", "core", `${imported.outside} external issue(s) on files outside the project were ignored`);
  }

  if (pastEnd > 0) {
    diag("warning", "core", `${pastEnd} external issue(s) point past the end of their file (stale report?) and were ignored`);
  }

  return { issues, files: inputs.map((i) => i.file) };
}

/** The external rule with its `rules` setting applied (severity, scope, exclusions); null when the setting turns it off. */
function configuredRule(ctx: RunContext, rule: ActiveRule, ruleExcluded: PluginRun["ruleExcluded"]): ActiveRule | null {
  const setting = ctx.config.rules[rule.id];

  if (setting === "off") {
    return null;
  }

  if (typeof setting === "string" && setting !== "on") {
    rule.severity = setting;
  } else if (typeof setting === "object") {
    if (setting.enabled === false) {
      return null;
    }

    rule.severity = setting.severity ?? rule.severity;
    rule.scope = setting.scope ?? rule.scope;

    if (setting.exclude?.length) {
      ruleExcluded.set(rule.id, matcher(setting.exclude));
    }

    if (setting.params) {
      ctx.diag("warning", "core", `Rule ${rule.id} is external and takes no parameters; ignored`);
    }
  }

  return rule;
}

const SEVERITY_BY_LEVEL: Record<ExternalLevel, Severity> = { error: "major", warning: "minor", note: "info", none: "info" };

/** Wildcard pattern (`*` matches any text) to a regular expression. */
function wildcard(pattern: string): RegExp {
  return new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
}

/** Rule definition of an external rule, before the `rules` settings. */
function externalRule(
  info: ExternalRuleInfo,
  level: ExternalLevel,
  languages: string[],
  options: { types: Record<string, IssueType>; effortMinutes: number },
): ActiveRule {
  const configured = Object.entries(options.types).find(([pattern]) => wildcard(pattern).test(info.id))?.[1];
  const type: IssueType = configured ?? (info.security ? "security-hotspot" : "code-smell");
  const severity = SEVERITY_BY_LEVEL[level];
  const scope: RuleScope = defaultScope(type);

  return {
    id: info.id,
    name: info.name,
    languages,
    type,
    severity,
    tags: ["external", info.id.split(":")[1]!],
    enabledByDefault: true,
    effortMinutes: options.effortMinutes,
    description: info.description ?? `Rule \`${info.ruleId}\` of ${info.tool}.`,
    rationale: `Reported by ${info.tool} and imported from its report; Qualis does not run or verify this rule. See the documentation of ${info.tool} for its rationale.`,
    references: info.helpUri?.startsWith("https://") ? [{ publisher: info.tool, id: info.ruleId, title: info.name, url: info.helpUri }] : [],
    plugin: "external",
    defaultSeverity: severity,
    paramValues: {},
    scope,
    external: { tool: info.tool, ruleId: info.ruleId, ...(info.helpUri && { helpUri: info.helpUri }) },
  };
}

/** Lowercase rule key used to recognise the same rule run by Qualis and by the external tool. */
function ruleKey(name: string): string {
  return name.toLowerCase().replace(/^@typescript-eslint\//, "ts-").replace(/[^a-z0-9]+/g, "-");
}

/**
 * Drops external issues that a Qualis plugin already reports on the same line
 * for the same rule (e.g. ESLint run by both the eslint rule pack and the project).
 */
export function withoutDuplicates(external: PluginIssue[], native: { issues: PluginIssue[] }[], active: Map<string, ActiveRule>): PluginIssue[] {
  if (external.length === 0) {
    return external;
  }

  const seen = new Set<string>();

  for (const { issues } of native) {
    for (const i of issues) {
      seen.add(`${i.range.startLine}\0${ruleKey(i.ruleId.slice(i.ruleId.indexOf(":") + 1))}`);
    }
  }

  return external.filter((i) => {
    const rule = active.get(i.ruleId);

    return !rule?.external || !seen.has(`${i.range.startLine}\0${ruleKey(rule.external.ruleId)}`);
  });
}
