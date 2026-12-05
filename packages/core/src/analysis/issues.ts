import { createHash } from "node:crypto";
import { CHARACTERISTIC_BY_TYPE, type ActiveRule, type FileAnalysis, type FunctionReport, type Issue, type PluginIssue } from "@qualis/schema";
import { LineIndex, type PluginFile } from "@qualis/plugin-api";
import { matcher } from "../files.js";
import { functionReport } from "../metrics.js";
import type { Diag, RunContext } from "./context.js";
import { withoutDuplicates, type ExternalIssues } from "./external.js";
import { inScope, type PluginRun } from "./plugins.js";

export interface AnalyzedFile {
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
}

/** Stable issue fingerprint: rule, file, normalised line text and occurrence rank. */
function fingerprint(ruleId: string, file: string, lineText: string, rank: number): string {
  return createHash("sha256")
    .update(`${ruleId}\0${file}\0${lineText.trim().replace(/\s+/g, " ")}\0${rank}`)
    .digest("hex")
    .slice(0, 20);
}

/**
 * Turns the results of the plugins, the rule packs and the external reports into the issues of each file, keeping
 * the rules enabled for that file (scope and exclusions) and dropping external issues Qualis already reports.
 */
export function collectIssues(ctx: RunContext, run: PluginRun, external: ExternalIssues, changed: Map<string, number[] | "all"> | null): AnalyzedFile[] {
  const { rules, ruleExcluded } = run;
  const isTest = matcher(ctx.config.testSources);
  const dropped = { duplicate: 0, testCode: 0, other: 0 };
  const analyzed: AnalyzedFile[] = run.results.map(({ file, plugin, content, analysis }) => {
    const test = isTest(file.path);
    const enabledForFile = new Set([...rules.active.values()].filter((r) => inScope(r, test) && !ruleExcluded.get(r.id)?.(file.path)).map((r) => r.id));
    const native = [{ plugin, issues: analysis.issues }, ...(run.packIssues.get(file.path) ?? [])];
    const fromReports = external.issues.get(file.path) ?? [];
    const unique = withoutDuplicates(fromReports, native, rules.active);
    const kept = new Set(unique);

    for (const i of fromReports) {
      if (kept.has(i) && enabledForFile.has(i.ruleId)) {
        continue;
      }

      const rule = rules.active.get(i.ruleId);

      if (rule && test && !inScope(rule, true)) {
        dropped.testCode++;
      } else if (!kept.has(i)) {
        dropped.duplicate++;
      } else {
        dropped.other++;
      }
    }

    const sources = [...native, { plugin: "external", issues: unique }];

    return { ...buildFile(file, plugin, content, analysis, sources, enabledForFile, rules.active, changed, ctx.diag), test };
  });

  if (external.files.length > 0) {
    const kept = analyzed.reduce((n, a) => n + a.issues.filter((i) => rules.active.get(i.ruleId)?.external).length, 0);
    const reasons = [
      dropped.duplicate > 0 && `${dropped.duplicate} already reported by Qualis`,
      dropped.testCode > 0 && `${dropped.testCode} in test code, outside their rule's scope`,
      dropped.other > 0 && `${dropped.other} disabled or excluded`,
    ].filter(Boolean);

    ctx.diag("info", "core", `Imported ${kept} external issue(s) from ${external.files.length} report(s)` + (reasons.length > 0 ? `; left out: ${reasons.join(", ")}` : ""));
  }

  return analyzed;
}

function buildFile(
  file: PluginFile,
  plugin: string,
  content: string,
  analysis: FileAnalysis,
  sources: { plugin: string; issues: PluginIssue[] }[],
  enabledIds: Set<string>,
  active: Map<string, ActiveRule>,
  changed: Map<string, number[] | "all"> | null,
  diag: Diag,
): Omit<AnalyzedFile, "test"> {
  const lines = new LineIndex(content);
  const lineCount = lines.lineCount;
  let newLines: Set<number> | null = null;

  if (changed) {
    const entry = changed.get(file.path);

    if (entry === "all") {
      newLines = new Set(Array.from({ length: lineCount }, (_, i) => i + 1));
    } else {
      newLines = new Set((entry ?? []).filter((l) => l <= lineCount));
    }
  }

  const codeLines = new Set<number>(
    analysis.codeLines ?? Array.from({ length: lineCount }, (_, i) => i + 1).filter((l) => lines.lineText(l).trim() !== ""),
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

      if (!enabledIds.has(raw.ruleId)) {
        // excluded for this file
        continue;
      }

      const lineText = lines.lineText(raw.range.startLine);
      const key = `${raw.ruleId}\0${lineText.trim()}`;
      const rank = ranks.get(key) ?? 0;

      ranks.set(key, rank + 1);
      const issue: Issue = {
        id: fingerprint(raw.ruleId, file.path, lineText, rank),
        ruleId: raw.ruleId,
        type: rule.type,
        characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
        severity: rule.severity,
        message: raw.message,
        path: file.path,
        range: raw.range,
        effortMinutes: raw.effortMinutes ?? rule.effortMinutes,
        tags: rule.tags,
        isNew: newLines ? newLines.has(raw.range.startLine) : false,
      };

      if (raw.secondaryLocations?.length) {
        issue.secondaryLocations = raw.secondaryLocations;
      }

      issues.push(issue);
    }
  }

  return { file, plugin, content, lines, analysis, issues, newLines, codeLines, functions: (analysis.functions ?? []).map(functionReport) };
}
