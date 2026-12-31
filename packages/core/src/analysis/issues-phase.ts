import { createHash } from "node:crypto";
import {
  CHARACTERISTIC_BY_TYPE,
  type ActiveRule,
  type FileAnalysis,
  type FunctionReport,
  type Issue,
  type PluginIssue,
} from "@qualis/schema";
import { LineIndex, type PluginFile } from "@qualis/plugin-api";
import { FileDiscovery } from "../file-discovery.js";
import { FunctionMeasures } from "../metrics/function-measures.js";
import type { Diag, RunContext } from "./run-context.js";
import { ExternalPhase } from "./external-phase.js";
import type { ExternalIssues } from "./external-issues.js";
import { PluginsPhase, type PluginRun } from "./plugins-phase.js";

export type AnalyzedFile = {
  file: PluginFile;
  /** Test code (`tests.sources`): left out of the size, complexity, duplication and coverage measures. */
  test: boolean;
  plugin: string;
  content: string;
  lines: LineIndex;
  analysis: FileAnalysis;
  issues: Issue[];
  newLines: Set<number> | null;
  codeLines: Set<number>;
  functions: FunctionReport[];
};

/** How many external issues are left out, by reason. */
type Dropped = { duplicate: number; testCode: number; other: number };

export class IssuesPhase {
  /** Stable issue fingerprint: rule, file, normalised line text and occurrence rank. */
  private static fingerprint(ruleId: string, file: string, lineText: string, rank: number): string {
    return createHash("sha256")
      .update(`${ruleId}\0${file}\0${lineText.trim().replace(/\s+/g, " ")}\0${rank}`)
      .digest("hex")
      .slice(0, 20);
  }

  /**
   * Turns the results of the plugins, the rule packs and the external reports into the issues of each file, keeping
   * the rules enabled for that file (scope and exclusions) and dropping external issues Qualis already reports.
   */
  static collectIssues(
    ctx: RunContext,
    run: PluginRun,
    external: ExternalIssues,
    changed: Map<string, number[] | "all"> | null,
  ): AnalyzedFile[] {
    const active = run.rules.active;
    const isTest = FileDiscovery.matcher(ctx.config.testSources);
    const dropped: Dropped = { duplicate: 0, testCode: 0, other: 0 };
    const analyzed: AnalyzedFile[] = run.results.map((result) => {
      const { file, plugin, analysis } = result;
      const test = isTest(file.path);
      const enabledIds = IssuesPhase.enabledRules(run, file.path, test);
      const native = [{ plugin, issues: analysis.issues }, ...(run.packIssues.get(file.path) ?? [])];
      const fromReports = external.issues.get(file.path) ?? [];
      const unique = ExternalPhase.withoutDuplicates(fromReports, native, active);
      const sources = [...native, { plugin: "external", issues: unique }];

      IssuesPhase.countDropped(dropped, fromReports, { unique: new Set(unique), enabledIds, active, test });

      return {
        ...IssuesPhase.buildFile(result, sources, { enabledIds, active }, changed, ctx.diag),
        test,
      };
    });

    if (external.files.length > 0) {
      const kept = analyzed.reduce((n, a) => n + a.issues.filter((i) => active.get(i.ruleId)?.external).length, 0);

      ctx.diag("info", "core", IssuesPhase.importSummary(kept, external.files.length, dropped));
    }

    return analyzed;
  }

  /** The active rules that apply to a file: those of its scope that do not exclude it. */
  private static enabledRules({ rules, ruleExcluded }: PluginRun, file: string, test: boolean): Set<string> {
    const enabled = [...rules.active.values()].filter(
      (r) => PluginsPhase.inScope(r, test) && !ruleExcluded.get(r.id)?.(file),
    );

    return new Set(enabled.map((r) => r.id));
  }

  /** Counts why the external issues of a file are left out. */
  private static countDropped(
    dropped: Dropped,
    fromReports: readonly PluginIssue[],
    file: { unique: Set<PluginIssue>; enabledIds: Set<string>; active: Map<string, ActiveRule>; test: boolean },
  ): void {
    for (const issue of fromReports) {
      const isUnique = file.unique.has(issue);

      if (isUnique && file.enabledIds.has(issue.ruleId)) {
        continue;
      }

      const rule = file.active.get(issue.ruleId);

      if (rule && file.test && !PluginsPhase.inScope(rule, true)) {
        dropped.testCode++;
      } else if (isUnique) {
        dropped.other++;
      } else {
        dropped.duplicate++;
      }
    }
  }

  private static importSummary(kept: number, reports: number, dropped: Dropped): string {
    const reasons = [
      dropped.duplicate > 0 && `${dropped.duplicate} already reported by Qualis`,
      dropped.testCode > 0 && `${dropped.testCode} in test code, outside their rule's scope`,
      dropped.other > 0 && `${dropped.other} disabled or excluded`,
    ].filter(Boolean);
    const leftOut = reasons.length > 0 ? `; left out: ${reasons.join(", ")}` : "";

    return `Imported ${kept} external issue(s) from ${reports} report(s)${leftOut}`;
  }

  private static buildFile(
    { file, plugin, content, analysis }: PluginRun["results"][number],
    sources: { plugin: string; issues: PluginIssue[] }[],
    { enabledIds, active }: { enabledIds: Set<string>; active: Map<string, ActiveRule> },
    changed: Map<string, number[] | "all"> | null,
    diag: Diag,
  ): Omit<AnalyzedFile, "test"> {
    const lines = new LineIndex(content);
    const lineCount = lines.lineCount;
    const newLines = changed ? IssuesPhase.newLinesOf(changed.get(file.path), lineCount) : null;

    const codeLines = new Set<number>(
      analysis.codeLines ??
        Array.from({ length: lineCount }, (_, i) => i + 1).filter((l) => lines.lineText(l).trim() !== ""),
    );
    const ranks = new Map<string, number>();
    const issues: Issue[] = [];

    for (const { plugin: source, issues: rawIssues } of sources) {
      for (const raw of rawIssues) {
        const rule = active.get(raw.ruleId);

        if (!rule || rule.plugin !== source) {
          diag("warning", source, `issue for rule ${raw.ruleId} ignored (rule unknown or disabled)`, file.path);
          continue;
        }

        // A rule excluded for this file.
        if (!enabledIds.has(raw.ruleId)) {
          continue;
        }

        const lineText = lines.lineText(raw.range.startLine);
        const key = `${raw.ruleId}\0${lineText.trim()}`;
        const rank = ranks.get(key) ?? 0;

        ranks.set(key, rank + 1);

        const issue: Issue = {
          id: IssuesPhase.fingerprint(raw.ruleId, file.path, lineText, rank),
          ruleId: raw.ruleId,
          type: rule.type,
          characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
          severity: rule.severity,
          message: raw.message,
          path: file.path,
          range: raw.range,
          effortMinutes: raw.effortMinutes ?? rule.effortMinutes,
          tags: rule.tags,
          isNew: newLines?.has(raw.range.startLine) ?? false,
        };

        if (raw.secondaryLocations?.length) {
          issue.secondaryLocations = raw.secondaryLocations;
        }

        issues.push(issue);
      }
    }

    return {
      file,
      plugin,
      content,
      lines,
      analysis,
      issues,
      newLines,
      codeLines,
      functions: (analysis.functions ?? []).map((fn) => FunctionMeasures.report(fn)),
    };
  }

  /** The new lines of a file: all of an untracked one, the changed ones that are inside it otherwise. */
  private static newLinesOf(entry: number[] | "all" | undefined, lineCount: number): Set<number> {
    if (entry === "all") {
      return new Set(Array.from({ length: lineCount }, (_, i) => i + 1));
    }

    return new Set((entry ?? []).filter((l) => l <= lineCount));
  }
}
