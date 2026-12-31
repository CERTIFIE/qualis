import type { ActiveRule, IssueType, PluginIssue, RuleScope, Severity } from "@qualis/schema";
import { DotnetProjects, type ProjectErrorLog } from "../dotnet-projects.js";
import {
  ExternalReports,
  ExternalRules,
  type ExternalImport,
  type ExternalLevel,
  type ExternalReportInput,
  type ExternalRuleInfo,
} from "../external/index.js";
import { FileDiscovery } from "../file-discovery.js";
import { RuleResolver } from "../rule-resolver.js";
import { Wildcard } from "../wildcard.js";
import type { ExternalIssues } from "./external-issues.js";
import type { PluginRun } from "./plugins-phase.js";
import { ReportFiles } from "./report-files.js";
import type { RunContext } from "./run-context.js";

/**
 * Imports the reports of other linters and analysers, and the .NET build error logs (each project's log only speaks
 * for the files of that project). Their rules join the active rules, with the `rules` settings applied.
 */
export class ExternalPhase {
  private static readonly SEVERITY_BY_LEVEL: Readonly<Record<ExternalLevel, Severity>> = {
    error: "major",
    warning: "minor",
    note: "info",
    none: "info",
  };

  static async run(ctx: RunContext, run: PluginRun): Promise<ExternalIssues> {
    const inputs = await ExternalPhase.inputs(ctx, run);

    if (inputs.length === 0) {
      return { issues: new Map(), files: [] };
    }

    const imported = await ExternalReports.read(inputs, ctx.baseDir);

    for (const w of imported.warnings) {
      ctx.diag("warning", "core", w);
    }

    const { issues, notAnalyzed, pastEnd } = ExternalPhase.place(ctx, run, imported);

    if (notAnalyzed > 0) {
      ctx.diag("info", "core", `${notAnalyzed} external issue(s) on files that are not analysed were ignored`);
    }

    if (imported.otherProject > 0) {
      ctx.diag(
        "info",
        "core",
        `${imported.otherProject} issue(s) of build error logs on files of other projects were ignored`,
      );
    }

    if (imported.outside > 0) {
      ctx.diag("info", "core", `${imported.outside} external issue(s) on files outside the project were ignored`);
    }

    if (pastEnd > 0) {
      ctx.diag(
        "warning",
        "core",
        `${pastEnd} external issue(s) point past the end of their file (stale report?) and were ignored`,
      );
    }

    return { issues, files: inputs.map((i) => i.file) };
  }

  /** The configured reports, and the build error log of each .NET project (a configured one is read as a log). */
  private static async inputs(ctx: RunContext, run: PluginRun): Promise<ExternalReportInput[]> {
    const { config, baseDir, diag } = ctx;
    const configuredReports = await ReportFiles.glob(config.externalIssues.reports, baseDir, ctx.outsideReport);

    if (config.externalIssues.reports.length > 0 && configuredReports.length === 0) {
      diag("warning", "core", `No external issue report matches ${config.externalIssues.reports.join(", ")}`);
    }

    const projects = config.externalIssues.dotnetErrorLogs
      ? run.discovered.map((f) => f.path).filter((f) => DotnetProjects.isProjectFile(f))
      : [];
    const errorLogs = projects.length > 0 ? await ExternalPhase.errorLogs(ctx, projects) : [];
    const ownerOf = DotnetProjects.projectOwner(projects);
    const errorLogFiles = new Set(errorLogs.map((l) => l.file));

    for (const log of errorLogs) {
      await ExternalPhase.checkErrorLog(ctx, run, log, ownerOf);
    }

    return [
      ...configuredReports.filter((f) => !errorLogFiles.has(f)).map((file) => ({ file })),
      ...errorLogs.map((l) => ({ file: l.file, compilerOnly: true, accept: (p: string) => ownerOf(p) === l.project })),
    ];
  }

  /** The build error logs of the .NET projects; those outside an untrusted project are not read, with a warning. */
  private static errorLogs(ctx: RunContext, projects: string[]): Promise<ProjectErrorLog[]> {
    if (ctx.options.trustProject) {
      return DotnetProjects.findErrorLogs(ctx.baseDir, projects);
    }

    return DotnetProjects.findErrorLogs(ctx.baseDir, projects, (project) =>
      ctx.diag(
        "warning",
        "security",
        `The build error log of ${project} is outside the project, which is not trusted: not read. Pass --trust to read it`,
        project,
      ),
    );
  }

  /** Names a build error log, and warns when sources of its project changed after it was written. */
  private static async checkErrorLog(
    ctx: RunContext,
    run: PluginRun,
    log: ProjectErrorLog,
    ownerOf: (file: string) => string | undefined,
  ): Promise<void> {
    const sources = run.results.filter((r) => ownerOf(r.file.path) === log.project).map((r) => r.file.absolutePath);
    const newer = await DotnetProjects.newerThan(log.file, sources);

    ctx.diag("info", "core", `Build error log of ${log.project}: ${ctx.reportName(log.file)}`);

    if (newer > 0) {
      ctx.diag(
        "warning",
        "core",
        `${ctx.reportName(log.file)} is older than ${newer} source file(s) of ${log.project}: rebuild the project to refresh it`,
      );
    }
  }

  /**
   * The findings on analysed files as issues; their rules join the active rules. Counts the findings on files that
   * are not analysed, and past the end of their file.
   */
  private static place(
    ctx: RunContext,
    run: PluginRun,
    imported: ExternalImport,
  ): { issues: Map<string, PluginIssue[]>; notAnalyzed: number; pastEnd: number } {
    const issues = new Map<string, PluginIssue[]>();
    const analyzedFiles = new Map(run.results.map((r) => [r.file.path, r]));
    const levels = new Map<string, ExternalLevel>();
    const languages = new Map<string, Set<string>>();
    let notAnalyzed = 0;
    let pastEnd = 0;

    for (const finding of imported.findings) {
      const target = analyzedFiles.get(finding.path);

      if (!target) {
        notAnalyzed++;
      } else if (finding.range.startLine > target.content.split("\n").length) {
        pastEnd++;
      } else {
        levels.set(finding.id, ExternalRules.maxLevel(levels.get(finding.id) ?? "none", finding.level));
        languages.set(finding.id, (languages.get(finding.id) ?? new Set()).add(target.file.language));

        issues.set(finding.path, [
          ...(issues.get(finding.path) ?? []),
          { ruleId: finding.id, message: finding.message, range: finding.range },
        ]);
      }
    }

    for (const info of imported.rules.values()) {
      const level = levels.get(info.id);

      if (level !== undefined) {
        const langs = [...(languages.get(info.id) ?? [])].sort();
        const rule = ExternalPhase.configuredRule(
          ctx,
          ExternalPhase.externalRule(info, level, langs, ctx.config.externalIssues),
          run.ruleExcluded,
        );

        if (rule) {
          run.rules.active.set(info.id, rule);
        }
      }
    }

    return { issues, notAnalyzed, pastEnd };
  }

  /**
   * Drops external issues that a Qualis plugin already reports on the same line
   * for the same rule (e.g. ESLint run by both the eslint rule pack and the project).
   */
  static withoutDuplicates(
    external: PluginIssue[],
    native: { issues: PluginIssue[] }[],
    active: Map<string, ActiveRule>,
  ): PluginIssue[] {
    if (external.length === 0) {
      return external;
    }

    const seen = new Set<string>();

    for (const { issues } of native) {
      for (const i of issues) {
        seen.add(`${i.range.startLine}\0${ExternalPhase.ruleKey(i.ruleId.slice(i.ruleId.indexOf(":") + 1))}`);
      }
    }

    return external.filter((i) => {
      const rule = active.get(i.ruleId);

      return !rule?.external || !seen.has(`${i.range.startLine}\0${ExternalPhase.ruleKey(rule.external.ruleId)}`);
    });
  }

  /** The external rule with its `rules` setting applied (severity, scope, exclusions); null when the setting turns it off. */
  private static configuredRule(
    ctx: RunContext,
    rule: ActiveRule,
    ruleExcluded: PluginRun["ruleExcluded"],
  ): ActiveRule | null {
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
        ruleExcluded.set(rule.id, FileDiscovery.matcher(setting.exclude));
      }

      if (setting.params) {
        ctx.diag("warning", "core", `Rule ${rule.id} is external and takes no parameters; ignored`);
      }
    }

    return rule;
  }

  /** Rule definition of an external rule, before the `rules` settings. */
  private static externalRule(
    info: ExternalRuleInfo,
    level: ExternalLevel,
    languages: string[],
    options: { types: Record<string, IssueType>; effortMinutes: number },
  ): ActiveRule {
    const configured = Object.entries(options.types).find(([pattern]) => Wildcard.matches(pattern, info.id))?.[1];
    const type: IssueType = configured ?? (info.security ? "security-hotspot" : "code-smell");
    const severity = ExternalPhase.SEVERITY_BY_LEVEL[level];
    const scope: RuleScope = RuleResolver.defaultScope(type);

    return {
      id: info.id,
      name: info.name,
      languages,
      type,
      severity,
      tags: ["external", info.id.split(":")[1] ?? ""],
      enabledByDefault: true,
      effortMinutes: options.effortMinutes,
      description: info.description ?? `Rule \`${info.ruleId}\` of ${info.tool}.`,
      rationale: `Reported by ${info.tool} and imported from its report; Qualis does not run or verify this rule. See the documentation of ${info.tool} for its rationale.`,
      references: info.helpUri?.startsWith("https://")
        ? [{ publisher: info.tool, id: info.ruleId, title: info.name, url: info.helpUri }]
        : [],
      plugin: "external",
      defaultSeverity: severity,
      paramValues: {},
      scope,
      external: { tool: info.tool, ruleId: info.ruleId, ...(info.helpUri && { helpUri: info.helpUri }) },
    };
  }

  /** Lowercase rule key used to recognise the same rule run by Qualis and by the external tool. */
  private static ruleKey(name: string): string {
    return name
      .toLowerCase()
      .replace(/^@typescript-eslint\//, "ts-")
      .replace(/[^a-z0-9]+/g, "-");
  }
}
