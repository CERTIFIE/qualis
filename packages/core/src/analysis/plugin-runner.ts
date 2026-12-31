import { readFile } from "node:fs/promises";
import type { ActiveRule, FileAnalysis, PluginIssue } from "@qualis/schema";
import { stripBom, type PluginFile } from "@qualis/plugin-api";
import type { PluginHandle } from "../plugins/plugin-handle.js";
import type { RuleResolution } from "../rule-resolution.js";
import type { RunContext } from "./run-context.js";

/** A file a language plugin analysed. */
type PluginResult = {
  file: PluginFile;
  plugin: string;
  content: string;
  analysis: FileAnalysis;
};

type EnabledRules = { id: string; params: ActiveRule["paramValues"] }[];

/** Runs the plugins on their files, one file after the other, and keeps what they return. */
export class PluginRunner {
  readonly results: PluginResult[] = [];
  /** Issues of the rule packs, per file. */
  readonly packIssues = new Map<string, { plugin: string; issues: PluginIssue[] }[]>();
  /** Files a language plugin claimed but could not analyse. */
  readonly failed = new Set<string>();

  private readonly contents = new Map<string, Promise<string>>();
  private done = 0;

  /** `total` is the number of file analyses, for the progress. */
  constructor(
    private readonly ctx: RunContext,
    private readonly rules: RuleResolution,
    private readonly total: number,
  ) {}

  /** The active rules of a plugin, as it receives them. */
  enabledRules(pluginId: string): EnabledRules {
    return [...this.rules.active.values()]
      .filter((r) => r.plugin === pluginId)
      .map((r) => ({ id: r.id, params: r.paramValues }));
  }

  /** Runs a prepared rule pack. */
  async runPack(pack: PluginHandle, files: readonly PluginFile[]): Promise<void> {
    const pluginId = pack.manifest.id;
    const rules = this.enabledRules(pluginId);

    for (const file of files) {
      try {
        await this.packFile(pack, file, rules);
      } catch (error) {
        this.ctx.diag("error", pluginId, `analysis failed: ${(error as Error).message}`, file.path);
      }

      this.analysed(file);
    }
  }

  /** Prepares a language plugin and runs it. */
  async runLanguage(plugin: PluginHandle, files: PluginFile[]): Promise<void> {
    const pluginId = plugin.manifest.id;
    const rules = this.enabledRules(pluginId);

    if (!(await this.prepareLanguage(plugin, files, rules))) {
      return;
    }

    for (const file of files) {
      try {
        await this.languageFile(plugin, file, rules);
      } catch (error) {
        const { message } = error as Error;

        this.ctx.diag(
          "error",
          pluginId,
          `analysis failed, the file is missing from the measures: ${message}`,
          file.path,
        );

        this.failed.add(file.path);
      }

      this.analysed(file);
    }
  }

  private async prepareLanguage(plugin: PluginHandle, files: PluginFile[], rules: EnabledRules): Promise<boolean> {
    const pluginId = plugin.manifest.id;

    try {
      await plugin.prepare(this.ctx.baseDir, files, rules, this.ctx.pluginLog(pluginId));

      return true;
    } catch (error) {
      const { message } = error as Error;

      // Every file of the plugin is then missing from the analysis: each one is named, none disappears silently.
      this.ctx.diag("error", pluginId, `prepare failed, ${files.length} file(s) not analysed: ${message}`);

      for (const file of files) {
        this.failed.add(file.path);
      }

      return false;
    }
  }

  private async packFile(pack: PluginHandle, file: PluginFile, rules: EnabledRules): Promise<void> {
    const pluginId = pack.manifest.id;
    const result = await pack.analyzeFile({ file, content: await this.contentOf(file), rules });

    this.report(pluginId, file, result.diagnostics);

    const list = this.packIssues.get(file.path) ?? [];

    list.push({ plugin: pluginId, issues: result.issues });
    this.packIssues.set(file.path, list);
  }

  private async languageFile(plugin: PluginHandle, file: PluginFile, rules: EnabledRules): Promise<void> {
    const pluginId = plugin.manifest.id;
    const content = await this.contentOf(file);
    const analysis = (await plugin.analyzeFile({ file, content, rules })) as FileAnalysis;

    this.report(pluginId, file, analysis.diagnostics);
    this.results.push({ file, plugin: pluginId, content, analysis });
  }

  private report(pluginId: string, file: PluginFile, diagnostics: FileAnalysis["diagnostics"]): void {
    for (const d of diagnostics ?? []) {
      this.ctx.diag(d.level, pluginId, d.message, file.path);
    }
  }

  /** The content of a file, read once for all the plugins. */
  private async contentOf(file: PluginFile): Promise<string> {
    const content = this.contents.get(file.path) ?? readFile(file.absolutePath, "utf8").then(stripBom);

    this.contents.set(file.path, content);

    return await content;
  }

  private analysed(file: PluginFile): void {
    this.ctx.progress({ type: "file-analyzed", path: file.path, done: ++this.done, total: this.total });
  }
}
