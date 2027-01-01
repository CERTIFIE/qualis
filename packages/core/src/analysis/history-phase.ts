import { createHash } from "node:crypto";
import { CHARACTERISTIC_BY_TYPE, type ActiveRule, type Issue } from "@qualis/schema";
import type { DiscoveredFile } from "../discovered-file.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { GitVersions } from "../git/git-versions.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import type { HistoryFinding } from "./history-finding.js";
import { HistoryScan } from "./history-scan.js";
import { PluginsPhase, type PluginRun } from "./plugins-phase.js";
import type { RunContext } from "./run-context.js";
import { VersionedFiles } from "./versioned-files.js";

/** Reports the secrets and the personal data that only the git history still holds. */
export class HistoryPhase {
  /** `base` is the revision new code is compared with; what came after it is new. */
  static async run(
    ctx: RunContext,
    run: PluginRun,
    files: readonly DiscoveredFile[],
    base: string | null,
  ): Promise<Issue[]> {
    const rules = [SensitiveRules.SECRET_IN_HISTORY, SensitiveRules.PERSONAL_IN_HISTORY].filter((id) =>
      run.rules.active.has(id),
    );

    if (rules.length === 0) {
      return [];
    }

    if (await GitRepository.isShallow(ctx.baseDir)) {
      ctx.diag(
        "warning",
        "core",
        "Secrets and personal data looked for in a part of the git history only, because the clone is shallow: fetch all of it (fetch-depth: 0)",
      );
    }

    const isTest = FileDiscovery.matcher(ctx.config.testSources);
    const isExcluded = FileDiscovery.matcher(VersionedFiles.excluded(ctx.config));
    const appliesTo = (rule: ActiveRule | undefined, path: string) =>
      rule !== undefined && PluginsPhase.inScope(rule, isTest(path)) && !run.ruleExcluded.get(rule.id)?.(path);
    const ruleOf = (name: string) => run.rules.active.get(SensitiveRules.historyRule(name));
    const { findings, isPartial } = await HistoryScan.run(
      ctx.baseDir,
      files,
      (name, path) =>
        !isExcluded(path) &&
        appliesTo(run.rules.active.get(`${SensitiveRules.PLUGIN_ID}:${name}`), path) &&
        appliesTo(ruleOf(name), path),
    );

    if (isPartial) {
      ctx.diag(
        "warning",
        "core",
        "The git history is too large to look for secrets in all of it: the oldest commits were not read",
      );
    }

    const isNew = await HistoryPhase.newVersions(ctx, findings, base);

    return findings.flatMap((finding) => {
      const rule = ruleOf(finding.rule);

      return rule ? [HistoryPhase.issue(rule, finding, isNew.has(finding.blob))] : [];
    });
  }

  private static async newVersions(
    ctx: RunContext,
    found: HistoryFinding[],
    base: string | null,
  ): Promise<Set<string>> {
    const versions = found.length > 0 && base !== null ? await GitVersions.list(ctx.baseDir, base) : [];

    return new Set(versions.map((v) => v.blob));
  }

  /** On the first line: the line of the finding is of another version of the file, which may not exist any more. */
  private static issue(rule: ActiveRule, finding: HistoryFinding, isNew: boolean): Issue {
    const { path, blob, line } = finding;

    return {
      id: createHash("sha256").update([rule.id, path, finding.rule, blob, line].join("\0")).digest("hex").slice(0, 20),
      ruleId: rule.id,
      type: rule.type,
      characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
      severity: rule.severity,
      message: HistoryPhase.message(finding),
      path,
      range: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 1 },
      effortMinutes: rule.effortMinutes,
      tags: rule.tags,
      isNew,
    };
  }

  private static message({ rule, what, line, commit, count }: HistoryFinding): string {
    const subject = `${what.charAt(0).toUpperCase()}${what.slice(1)}`;
    const where = commit ? `commit ${commit.name} of ${commit.day}` : "an earlier commit";

    if (SensitiveRules.isPersonal(rule)) {
      const others = count > 1 ? `, the first of ${count} values` : "";

      return `${subject} in the git history, at line ${line} of this file in ${where}${others}: check whether it is of a real person; only rewriting the history erases it.`;
    }

    return `${subject} in the git history, at line ${line} of this file in ${where}: removing it from the file is not enough, check that it was revoked.`;
  }
}
