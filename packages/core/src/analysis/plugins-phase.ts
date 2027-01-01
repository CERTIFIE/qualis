import type { ActiveRule } from "@qualis/schema";
import type { PluginFile } from "@qualis/plugin-api";
import type { DiscoveredFile } from "../discovered-file.js";
import { FileDiscovery } from "../file-discovery.js";
import type { PluginHandle } from "../plugins/plugin-handle.js";
import { PluginChecks } from "../plugins/plugin-checks.js";
import type { RuleResolution } from "../rule-resolution.js";
import { RuleResolver } from "../rule-resolver.js";
import type { RunContext } from "./run-context.js";
import { SensitiveRules } from "../sensitive/sensitive-rules.js";
import { SourceTextRules } from "../source-text/source-text-rules.js";
import type { SkippedFile } from "../skipped-file.js";
import { LinterRules } from "../linters/linter-rules.js";
import { PluginRunner } from "./plugin-runner.js";

export type PluginRun = {
  rules: RuleResolution;
  /** Per rule: the files its `exclude` patterns leave out. */
  ruleExcluded: Map<string, (file: string) => boolean>;
  discovered: DiscoveredFile[];
  results: PluginRunner["results"];
  /** Issues of the rule packs, per file. */
  packIssues: PluginRunner["packIssues"];
  /** Files a language plugin claimed but could not analyse. */
  failed: Set<string>;
};

export class PluginsPhase {
  /** True when the rule applies to production code or test code, as `test` says. */
  static inScope(rule: ActiveRule, test: boolean) {
    return rule.scope === "all" || (rule.scope === "test") === test;
  }

  /** Assigns each discovered file to the language plugin of its extension (the longest that matches). */
  private static assignFiles(
    ctx: RunContext,
    languagePlugins: PluginHandle[],
    files: DiscoveredFile[],
  ): Map<PluginHandle, PluginFile[]> {
    const byExtension = new Map<string, { plugin: PluginHandle; language: string }>();

    for (const plugin of languagePlugins) {
      for (const language of plugin.manifest.languages) {
        for (const ext of language.extensions) {
          const existing = byExtension.get(ext);

          if (existing) {
            ctx.diag(
              "warning",
              "core",
              `Extension ${ext} is claimed by ${existing.plugin.manifest.id} and ${plugin.manifest.id}; using ${existing.plugin.manifest.id}`,
            );

            continue;
          }

          byExtension.set(ext, { plugin, language: language.id });
        }
      }
    }

    const assigned = new Map<PluginHandle, PluginFile[]>();

    for (const f of files) {
      const lower = f.path.toLowerCase();
      const ext = [...byExtension.keys()].filter((e) => lower.endsWith(e)).sort((a, b) => b.length - a.length)[0];

      if (!ext) {
        continue;
      }

      const target = byExtension.get(ext)!;
      const list = assigned.get(target.plugin) ?? [];

      list.push({ path: f.path, absolutePath: f.absolutePath, language: target.language });
      assigned.set(target.plugin, list);
    }

    return assigned;
  }

  /**
   * The active rules to drop because rule packs replace them: a rule is superseded when every rule that declares to
   * supersede it is enabled and belongs to a prepared pack. A rule that several pack rules replace only together (CA5350,
   * CA5351 and CA5358 for the algorithms and the modes of `csharp:no-weak-cipher`) stays while one of them is off. An
   * explicit setting in the configuration keeps the rule.
   */
  private static supersededRules(
    ctx: RunContext,
    packs: PluginHandle[],
    prepared: Set<PluginHandle>,
    rules: RuleResolution,
  ): Map<string, string[]> {
    const declarers = new Map<string, { id: string; pack: PluginHandle }[]>();

    for (const pack of packs) {
      for (const rule of pack.manifest.rules) {
        for (const id of rule.supersedes ?? []) {
          declarers.set(id, [...(declarers.get(id) ?? []), { id: rule.id, pack }]);
        }
      }
    }

    const superseded = new Map<string, string[]>();

    for (const [id, by] of declarers) {
      const replaced = by.every((rule) => rules.active.has(rule.id) && prepared.has(rule.pack));

      if (replaced && rules.active.has(id) && ctx.config.rules[id] === undefined) {
        superseded.set(
          id,
          by.map((rule) => rule.id),
        );
      }
    }

    return superseded;
  }

  /**
   * Prepares the rule packs and drops the rules of a pack that cannot run; the rules a prepared pack supersedes are
   * dropped instead, so that a pack that cannot run (e.g. the project does not build) never disables them.
   */
  private static async prepareRulePacks(
    ctx: RunContext,
    packFiles: Map<PluginHandle, PluginFile[]>,
    rules: RuleResolution,
    runner: PluginRunner,
  ): Promise<Set<PluginHandle>> {
    const prepared = new Set<PluginHandle>();

    await Promise.all(
      [...packFiles].map(async ([pack, files]) => {
        if (files.length === 0) {
          return;
        }

        try {
          await pack.prepare(
            ctx.baseDir,
            files,
            runner.enabledRules(pack.manifest.id),
            ctx.pluginLog(pack.manifest.id),
          );

          prepared.add(pack);
        } catch (error) {
          ctx.diag("warning", pack.manifest.id, `prepare failed, its rules are skipped: ${(error as Error).message}`);
        }
      }),
    );

    for (const [id, by] of PluginsPhase.supersededRules(ctx, [...packFiles.keys()], prepared, rules)) {
      rules.active.delete(id);
      ctx.diag("info", "core", `Rule ${id} is superseded by ${by.join(", ")}`);
    }

    const unprepared = new Set([...packFiles.keys()].filter((p) => !prepared.has(p)).map((p) => p.manifest.id));

    for (const r of rules.active.values()) {
      if (unprepared.has(r.plugin)) {
        rules.active.delete(r.id);
      }
    }

    return prepared;
  }

  /** Discovers the files and runs the language plugins and rule packs on them. */
  static async runPlugins(ctx: RunContext, plugins: PluginHandle[]): Promise<PluginRun> {
    const { config, baseDir, diag } = ctx;
    const languagePlugins = plugins.filter((p) => PluginChecks.kindOf(p.manifest) === "language");
    const rulePacks = plugins.filter((p) => PluginChecks.kindOf(p.manifest) === "rule-pack");

    const rules = RuleResolver.resolve(
      [...plugins.map((p) => p.manifest), SensitiveRules.MANIFEST, SourceTextRules.MANIFEST],
      config.rules,
      await LinterRules.load(baseDir, ctx.options.trustProject ?? false),
    );

    for (const warning of rules.warnings) {
      diag("warning", "core", warning);
    }

    const ruleExcluded = new Map([...rules.excludes].map(([id, patterns]) => [id, FileDiscovery.matcher(patterns)]));
    const discovered = await FileDiscovery.discover(baseDir, config);

    PluginsPhase.reportSkipped(ctx, discovered.skipped);

    const assigned = PluginsPhase.assignFiles(ctx, languagePlugins, discovered.files);
    const allFiles = [...assigned.values()].flat();
    const packFiles = new Map(
      rulePacks.map((pack) => {
        const languages = new Set(pack.manifest.languages.map((l) => l.id));

        return [pack, allFiles.filter((f) => languages.has(f.language))] as const;
      }),
    );
    const total = allFiles.length + [...packFiles.values()].reduce((s, l) => s + l.length, 0);

    ctx.progress({ type: "files-discovered", total });

    const runner = new PluginRunner(ctx, rules, total);
    const preparedPacks = await PluginsPhase.prepareRulePacks(ctx, packFiles, rules, runner);
    const packWork = [...packFiles]
      .filter(([pack]) => preparedPacks.has(pack))
      .map(async ([pack, files]) => await runner.runPack(pack, files));
    const languageWork = [...assigned].map(async ([plugin, files]) => await runner.runLanguage(plugin, files));

    await Promise.all([...languageWork, ...packWork]);

    const { results, packIssues, failed } = runner;

    return { rules, ruleExcluded, discovered: discovered.files, results, packIssues, failed };
  }

  /** Reports the files that are not analysed; a link out of the project is a security warning. */
  private static reportSkipped(ctx: RunContext, skipped: readonly SkippedFile[]): void {
    for (const s of skipped) {
      if (s.outside) {
        ctx.diag(
          "warning",
          "security",
          `Not analysed: ${s.reason}. Its content is kept out of the report; check why the repository links there.`,
          s.path,
        );
      } else {
        ctx.diag("info", "core", `Skipped: ${s.reason}`, s.path);
      }
    }
  }
}
