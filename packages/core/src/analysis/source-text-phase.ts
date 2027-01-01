import { createHash } from "node:crypto";
import { LineIndex } from "@qualis/plugin-api";
import { CHARACTERISTIC_BY_TYPE, type ActiveRule, type Issue } from "@qualis/schema";
import type { DiscoveredFile } from "../discovered-file.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { BidirectionalText } from "../source-text/bidirectional-text.js";
import { SourceTextRules } from "../source-text/source-text-rules.js";
import { TextSuppressions } from "../text-suppressions.js";
import type { AnalyzedFile } from "./issues-phase.js";
import { PluginsPhase, type PluginRun } from "./plugins-phase.js";
import type { RunContext } from "./run-context.js";
import { VersionedFiles } from "./versioned-files.js";

/** Looks for invisible characters that reorder the text, in every text file: those git does not ignore, in a repository. */
export class SourceTextPhase {
  /** Adds the issues of the analysed files to them, and returns those of the other files. */
  static async run(
    ctx: RunContext,
    run: PluginRun,
    analyzed: AnalyzedFile[],
    changed: Map<string, number[] | "all"> | null,
  ): Promise<Issue[]> {
    const rules = [...run.rules.active.values()].filter((r) => r.plugin === SourceTextRules.PLUGIN_ID);
    const others: Issue[] = [];

    if (rules.length === 0) {
      return others;
    }

    const byPath = new Map(analyzed.map((a) => [a.file.path, a]));
    const isTest = FileDiscovery.matcher(ctx.config.testSources);

    for (const file of await SourceTextPhase.files(ctx)) {
      const code = byPath.get(file.path);
      const text = code?.content ?? (await VersionedFiles.textOf(file));

      for (const rule of BidirectionalText.isIn(text) ? rules : []) {
        if (PluginsPhase.inScope(rule, isTest(file.path)) && !run.ruleExcluded.get(rule.id)?.(file.path)) {
          (code?.issues ?? others).push(...SourceTextPhase.inFile(rule, file.path, text, changed?.get(file.path)));
        }
      }
    }

    return others;
  }

  private static async files(ctx: RunContext): Promise<DiscoveredFile[]> {
    const { files } = (await GitRepository.isWorkTree(ctx.baseDir))
      ? await VersionedFiles.discover(ctx.baseDir, ctx.config)
      : await FileDiscovery.discover(ctx.baseDir, { ...ctx.config, include: ["**/*"] });

    return files;
  }

  private static inFile(rule: ActiveRule, file: string, text: string, changed: number[] | "all" | undefined): Issue[] {
    const lines = new LineIndex(text);
    const accepted = TextSuppressions.of(text, lines);

    return BidirectionalText.find(text, lines)
      .filter(({ range }) => !accepted.isSuppressed(rule.id, range.startLine))
      .map(({ range, characters }, rank) => ({
        id: createHash("sha256")
          .update(`${rule.id}\0${file}\0${characters.join()}\0${rank}`)
          .digest("hex")
          .slice(0, 20),
        ruleId: rule.id,
        type: rule.type,
        characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
        severity: rule.severity,
        message: `This line is shown in a different order than the one it is read in, because of invisible characters: ${characters.join(", ")}. Remove them, or write them as escape sequences.`,
        path: file,
        range,
        effortMinutes: rule.effortMinutes,
        tags: rule.tags,
        isNew: changed === "all" || (changed ?? []).includes(range.startLine),
      }));
  }
}
