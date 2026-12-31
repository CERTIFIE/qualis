import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { CHARACTERISTIC_BY_TYPE, type ActiveRule, type Issue, type TextRange } from "@qualis/schema";
import { stripBom } from "@qualis/plugin-api";
import { ConfigDefaults } from "../config/config-defaults.js";
import type { ResolvedConfig } from "../config/resolved-config.js";
import type { DiscoveredFile } from "../discovered-file.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { SensitiveFile } from "../sensitive/sensitive-file.js";
import type { SensitiveFinding } from "../sensitive/sensitive-finding.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import { SensitiveScanner } from "../sensitive/sensitive-scanner.js";
import type { AnalyzedFile } from "./issues-phase.js";
import { PluginsPhase, type PluginRun } from "./plugins-phase.js";
import type { RunContext } from "./run-context.js";

type Changed = Map<string, number[] | "all"> | null;

/** The secrets and the personal data found in the files. */
export type SensitiveIssues = {
  /** Issues of files that no language plugin analyses; those of the others are with their file. */
  issues: Issue[];
  /** Where the values are in each file, to hide them in the sources of the report. */
  values: Map<string, TextRange[]>;
};

/**
 * Looks for secrets and personal data in the files that are, or are about to be, in the repository: those git tracks,
 * also when `.gitignore` names them, and the new ones it does not ignore.
 */
export class SensitivePhase {
  /** Excluded from the analysis of the code, because it is not written by hand; what is in the repository counts here. */
  private static readonly NOT_VERSIONED = ["**/node_modules/**", "**/.git/**", "**/.qualis/**"];

  /** The rule of the language plugins on the credentials assigned to variables. */
  private static readonly CODE_RULE = /^[a-z][a-z0-9-]*:no-hardcoded-credentials$/;

  static async run(
    ctx: RunContext,
    run: PluginRun,
    analyzed: AnalyzedFile[],
    changed: Changed,
  ): Promise<SensitiveIssues> {
    const result: SensitiveIssues = { issues: [], values: SensitivePhase.codeValues(analyzed) };
    const active = [...run.rules.active.values()].filter((r) => r.plugin === SensitiveRules.PLUGIN_ID);

    if (active.length === 0) {
      return result;
    }

    if (!(await GitRepository.isWorkTree(ctx.baseDir))) {
      for (const { id } of active) {
        run.rules.active.delete(id);
      }

      ctx.diag("info", "core", "Secrets and personal data not looked for: the folder is not in a git work tree");

      return result;
    }

    const byPath = new Map(analyzed.map((a) => [a.file.path, a]));
    const isTest = FileDiscovery.matcher(ctx.config.testSources);

    for (const found of await SensitivePhase.files(ctx)) {
      const code = byPath.get(found.path);
      const file = new SensitiveFile(
        found.path,
        code?.content ?? (await SensitivePhase.textOf(found)),
        code !== undefined,
      );
      const rules = active.filter(
        (r) => PluginsPhase.inScope(r, isTest(found.path)) && !run.ruleExcluded.get(r.id)?.(found.path),
      );
      const { issues, values } = SensitivePhase.inFile(file, rules, code, changed?.get(found.path));

      (code?.issues ?? result.issues).push(...issues);

      if (code) {
        result.values.set(found.path, [...(result.values.get(found.path) ?? []), ...values]);
      }
    }

    return result;
  }

  /** The files git does not ignore under a folder, less the ones `exclude` names. */
  static async discover(baseDir: string, config: ResolvedConfig) {
    const builtIn = new Set(ConfigDefaults.BUILT_IN_EXCLUDES);

    return await FileDiscovery.discover(baseDir, {
      include: ["**/*"],
      exclude: [...SensitivePhase.NOT_VERSIONED, ...config.exclude.filter((pattern) => !builtIn.has(pattern))],
      respectGitignore: true,
    });
  }

  /** The text of a file; empty for a binary one, which is judged by its name. */
  static async textOf(file: DiscoveredFile): Promise<string> {
    const content = await readFile(file.absolutePath);

    // UTF-16 with its byte order mark, as some Windows tools write it.
    if (content[0] === 0xff && content[1] === 0xfe) {
      return stripBom(content.toString("utf16le"));
    }

    return content.subarray(0, 8000).includes(0) ? "" : stripBom(content.toString("utf8"));
  }

  private static async files(ctx: RunContext): Promise<DiscoveredFile[]> {
    const { files, skipped } = await SensitivePhase.discover(ctx.baseDir, ctx.config);
    const large = skipped.filter((s) => !s.outside).map((s) => s.path);

    if (large.length > 0) {
      ctx.diag("warning", "core", `Too large to look for secrets and personal data: ${large.join(", ")}`);
    }

    return files;
  }

  /** The credentials the language plugins report. */
  private static codeValues(analyzed: AnalyzedFile[]): Map<string, TextRange[]> {
    const values = new Map<string, TextRange[]>();

    for (const { file, issues } of analyzed) {
      const ranges = issues.filter((i) => SensitivePhase.CODE_RULE.test(i.ruleId)).map((i) => i.range);

      if (ranges.length > 0) {
        values.set(file.path, ranges);
      }
    }

    return values;
  }

  private static inFile(
    file: SensitiveFile,
    rules: readonly ActiveRule[],
    code: AnalyzedFile | undefined,
    changed: number[] | "all" | undefined,
  ): { issues: Issue[]; values: TextRange[] } {
    const byRule = new Map<string, SensitiveFinding[]>();
    const findings = SensitiveScanner.scan(file);
    // A credential that a language plugin reports is not reported twice.
    const known = new Set(
      (code?.issues ?? []).filter((i) => SensitivePhase.CODE_RULE.test(i.ruleId)).map((i) => i.range.startLine),
    );

    for (const finding of findings) {
      const isCredential = finding.rule === "written-credential" || finding.rule === "api-token";

      if (!isCredential || !known.has(file.lines.lineOf(finding.start))) {
        byRule.set(finding.rule, [...(byRule.get(finding.rule) ?? []), finding]);
      }
    }

    const issues = rules.flatMap((rule) => {
      const name = rule.id.slice(rule.id.indexOf(":") + 1);
      const found = byRule.get(name) ?? [];
      const isNew = ({ start, end }: SensitiveFinding) => SensitivePhase.isNew(file.lines.range(start, end), changed);

      if (!SensitiveRules.isPersonal(name)) {
        return found.map((f, i) => SensitivePhase.issue(rule, file, f, { rank: i, isNew: isNew(f) }));
      }

      // One issue for each file, on its first new value.
      const shown = found.find((f) => isNew(f)) ?? found[0];

      return shown
        ? [SensitivePhase.issue(rule, file, shown, { rank: 0, isNew: isNew(shown), count: found.length })]
        : [];
    });
    const ruleNames = new Set(rules.map((r) => r.id.slice(r.id.indexOf(":") + 1)));
    const values = findings.filter((f) => ruleNames.has(f.rule)).map((f) => file.lines.range(f.start, f.end));

    return { issues, values };
  }

  private static isNew({ startLine, endLine }: TextRange, changed: number[] | "all" | undefined): boolean {
    return changed === "all" || (changed ?? []).some((line) => line >= startLine && line <= endLine);
  }

  /** The issue never holds the value, and neither does its id: a short value could be found again from a hash. */
  private static issue(
    rule: ActiveRule,
    file: SensitiveFile,
    { what, start, end }: SensitiveFinding,
    { rank, isNew, count = 1 }: { rank: number; isNew: boolean; count?: number },
  ): Issue {
    return {
      id: createHash("sha256").update(`${rule.id}\0${file.file}\0${rank}`).digest("hex").slice(0, 20),
      ruleId: rule.id,
      type: rule.type,
      characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
      severity: rule.severity,
      message: SensitivePhase.message(rule, what, count),
      path: file.file,
      range: file.lines.range(start, end),
      effortMinutes: rule.effortMinutes,
      tags: rule.tags,
      isNew,
    };
  }

  private static message({ id }: ActiveRule, what: string, count: number): string {
    const name = id.slice(id.indexOf(":") + 1);
    const subject = `${what.charAt(0).toUpperCase()}${what.slice(1)}`;

    if (SensitiveRules.isPersonal(name)) {
      const others = count > 1 ? `, the first of ${count} values in this file` : "";

      return `${subject} in a file git does not ignore${others}: check whether it is of a real person, and replace it with invented data.`;
    }

    if (name === "certificate") {
      return `${subject} in a file git does not ignore: check that it has a reason to be there and that its private key is not in the repository.`;
    }

    if (name === "secret-file") {
      return `${subject} that git does not ignore: add it to .gitignore, remove it from the repository and replace the secrets it holds.`;
    }

    return `${subject} in a file git does not ignore: revoke it, and keep the new one outside the repository.`;
  }
}
