import { readFile } from "node:fs/promises";
import type { ActiveRule, FileAnalysis, PluginIssue } from "@qualis/schema";
import { stripBom, type PluginFile } from "@qualis/plugin-api";
import { discoverFiles, matcher, type DiscoveredFile } from "../files.js";
import { kindOf, type PluginHandle } from "../plugins/host.js";
import { resolveRules, type RuleResolution } from "../rules.js";
import type { RunContext } from "./context.js";

/** A file a language plugin analysed. */
export interface PluginResult {
  file: PluginFile;
  plugin: string;
  content: string;
  analysis: FileAnalysis;
}

export interface PluginRun {
  rules: RuleResolution;
  /** Per rule: the files its `exclude` patterns leave out. */
  ruleExcluded: Map<string, (file: string) => boolean>;
  discovered: DiscoveredFile[];
  results: PluginResult[];
  /** Issues of the rule packs, per file. */
  packIssues: Map<string, { plugin: string; issues: PluginIssue[] }[]>;
  /** Files a language plugin claimed but could not analyse. */
  failed: Set<string>;
}

/** True when the rule applies to production code or test code, as `test` says. */
export const inScope = (rule: ActiveRule, test: boolean) => rule.scope === "all" || (rule.scope === "test") === test;

/** Assigns each discovered file to the language plugin of its extension (the longest that matches). */
function assignFiles(ctx: RunContext, languagePlugins: PluginHandle[], files: DiscoveredFile[]): Map<PluginHandle, PluginFile[]> {
  const byExtension = new Map<string, { plugin: PluginHandle; language: string }>();

  for (const plugin of languagePlugins) {
    for (const language of plugin.manifest.languages) {
      for (const ext of language.extensions) {
        const existing = byExtension.get(ext);

        if (existing) {
          ctx.diag("warning", "core", `Extension ${ext} is claimed by ${existing.plugin.manifest.id} and ${plugin.manifest.id}; using ${existing.plugin.manifest.id}`);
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
 * Prepares the rule packs and drops the rules of a pack that cannot run; the rules a prepared pack supersedes are
 * dropped instead, so that a pack that cannot run (e.g. the project does not build) never disables them.
 */
async function prepareRulePacks(
  ctx: RunContext,
  packFiles: Map<PluginHandle, PluginFile[]>,
  rules: RuleResolution,
  enabledRulesOf: (pluginId: string) => { id: string; params: ActiveRule["paramValues"] }[],
): Promise<Set<PluginHandle>> {
  const prepared = new Set<PluginHandle>();

  await Promise.all(
    [...packFiles].map(async ([pack, files]) => {
      if (files.length === 0) {
        return;
      }

      try {
        await pack.prepare(ctx.baseDir, files, enabledRulesOf(pack.manifest.id), ctx.pluginLog(pack.manifest.id));
        prepared.add(pack);
      } catch (error) {
        ctx.diag("warning", pack.manifest.id, `prepare failed, its rules are skipped: ${(error as Error).message}`);
      }
    }),
  );
  const superseded = new Map<string, string>();

  for (const rule of rules.active.values()) {
    const pack = [...packFiles.keys()].find((p) => p.manifest.id === rule.plugin);

    if (!pack || !prepared.has(pack)) {
      continue;
    }

    for (const id of rule.supersedes ?? []) {
      // An explicit setting in the configuration keeps the rule.
      if (rules.active.has(id) && ctx.config.rules[id] === undefined) {
        superseded.set(id, rule.id);
      }
    }
  }

  for (const [id, by] of superseded) {
    rules.active.delete(id);
    ctx.diag("info", "core", `Rule ${id} is superseded by ${by}`);
  }

  for (const pack of packFiles.keys()) {
    if (!prepared.has(pack)) {
      for (const r of [...rules.active.values()]) {
        if (r.plugin === pack.manifest.id) {
          rules.active.delete(r.id);
        }
      }
    }
  }

  return prepared;
}

/** Discovers the files and runs the language plugins and rule packs on them. */
export async function runPlugins(ctx: RunContext, plugins: PluginHandle[]): Promise<PluginRun> {
  const { config, baseDir, diag } = ctx;
  const languagePlugins = plugins.filter((p) => kindOf(p.manifest) === "language");
  const rulePacks = plugins.filter((p) => kindOf(p.manifest) === "rule-pack");

  const rules = resolveRules(plugins.map((p) => p.manifest), config.rules);

  for (const warning of rules.warnings) {
    diag("warning", "core", warning);
  }

  const ruleExcluded = new Map([...rules.excludes].map(([id, patterns]) => [id, matcher(patterns)]));

  const discovered = await discoverFiles(baseDir, config);

  for (const s of discovered.skipped) {
    if (s.outside) {
      diag("warning", "security", `Not analysed: ${s.reason}. Its content is kept out of the report; check why the repository links there.`, s.path);
    } else {
      diag("info", "core", `Skipped: ${s.reason}`, s.path);
    }
  }

  const assigned = assignFiles(ctx, languagePlugins, discovered.files);
  const allFiles = [...assigned.values()].flat();
  const packFiles = new Map(
    rulePacks.map((pack) => {
      const languages = new Set(pack.manifest.languages.map((l) => l.id));

      return [pack, allFiles.filter((f) => languages.has(f.language))] as const;
    }),
  );
  const total = allFiles.length + [...packFiles.values()].reduce((s, l) => s + l.length, 0);

  ctx.progress({ type: "files-discovered", total });

  const enabledRulesOf = (pluginId: string) =>
    [...rules.active.values()].filter((r) => r.plugin === pluginId).map((r) => ({ id: r.id, params: r.paramValues }));
  const contents = new Map<string, Promise<string>>();
  const contentOf = (file: PluginFile) => {
    let content = contents.get(file.path);

    if (!content) {
      contents.set(file.path, (content = readFile(file.absolutePath, "utf8").then(stripBom)));
    }

    return content;
  };
  let done = 0;
  const analysed = (file: PluginFile) => ctx.progress({ type: "file-analyzed", path: file.path, done: ++done, total });

  const preparedPacks = await prepareRulePacks(ctx, packFiles, rules, enabledRulesOf);

  // Rule packs: issues per file.
  const packIssues: PluginRun["packIssues"] = new Map();
  const packWork = [...packFiles].filter(([pack]) => preparedPacks.has(pack)).map(async ([pack, files]) => {
    const pluginId = pack.manifest.id;
    const enabled = enabledRulesOf(pluginId);

    for (const file of files) {
      try {
        const result = await pack.analyzeFile({ file, content: await contentOf(file), rules: enabled });

        for (const d of result.diagnostics ?? []) {
          diag(d.level, pluginId, d.message, file.path);
        }

        const list = packIssues.get(file.path) ?? [];

        list.push({ plugin: pluginId, issues: result.issues });
        packIssues.set(file.path, list);
      } catch (error) {
        diag("error", pluginId, `analysis failed: ${(error as Error).message}`, file.path);
      }

      analysed(file);
    }
  });

  // Language plugins: one worker per plugin, files in order.
  const results: PluginResult[] = [];
  const failed = new Set<string>();
  const languageWork = [...assigned].map(async ([plugin, files]) => {
    const pluginId = plugin.manifest.id;
    const enabled = enabledRulesOf(pluginId);

    try {
      await plugin.prepare(baseDir, files, enabled, ctx.pluginLog(pluginId));
    } catch (error) {
      // Every file of the plugin is then missing from the analysis: each one is named, none disappears silently.
      diag("error", pluginId, `prepare failed, ${files.length} file(s) not analysed: ${(error as Error).message}`);

      for (const file of files) {
        failed.add(file.path);
      }

      return;
    }

    for (const file of files) {
      try {
        const content = await contentOf(file);
        const analysis = (await plugin.analyzeFile({ file, content, rules: enabled })) as FileAnalysis;

        for (const d of analysis.diagnostics ?? []) {
          diag(d.level, pluginId, d.message, file.path);
        }

        results.push({ file, plugin: pluginId, content, analysis });
      } catch (error) {
        diag("error", pluginId, `analysis failed, the file is missing from the measures: ${(error as Error).message}`, file.path);
        failed.add(file.path);
      }

      analysed(file);
    }
  });

  await Promise.all([...languageWork, ...packWork]);

  return { rules, ruleExcluded, discovered: discovered.files, results, packIssues, failed };
}
