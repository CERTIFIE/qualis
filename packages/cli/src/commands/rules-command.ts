import path from "node:path";
import { parseArgs } from "node:util";
import {
  ConfigResolver,
  PluginLoader,
  RuleResolver,
  SensitiveRules,
  SourceTextRules,
  type ResolvedConfig,
  type RuleResolution,
} from "@qualis/core";
import type { PluginManifest, RuleDefinition } from "@qualis/schema";
import { CliManifest } from "../cli-manifest.js";
import { ExitCodes } from "../exit-codes.js";
import { Style } from "../terminal/style.js";
import { TerminalLogger } from "../terminal/terminal-logger.js";
import { TerminalPrompt } from "../terminal/terminal-prompt.js";
import { TrustStore } from "../trust-store.js";
import { Trust } from "../trust.js";

type ActiveRules = RuleResolution["active"];

/** `qualis rules [dir]`: lists the rules of the configured plugins. */
export class RulesCommand {
  /** Runs the command; returns the exit code. */
  static async run(args: string[]): Promise<number> {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { json: { type: "boolean" }, config: { type: "string", short: "c" }, trust: { type: "boolean" } },
    });
    const baseDir = path.resolve(positionals[0] ?? ".");
    const config = ConfigResolver.load(baseDir, values.config);
    const trustProject = await RulesCommand.trust(baseDir, config, Boolean(values.trust));
    const manifests = await RulesCommand.manifests(baseDir, config, trustProject);
    const { active } = RuleResolver.resolve(manifests, config.rules);

    process.stdout.write(values.json ? RulesCommand.json(manifests, active) : RulesCommand.text(manifests, active));

    return ExitCodes.ok;
  }

  private static async trust(baseDir: string, config: ResolvedConfig, flag: boolean): Promise<boolean> {
    const request = Trust.request("", config, {
      resolveFrom: [CliManifest.DIR],
      commandsOverridden: true,
      readsLinters: false,
    });

    return await Trust.decide(request ? [request] : [], {
      flag,
      interactive: TerminalPrompt.canAsk(),
      memory: { folder: baseDir, store: new TrustStore() },
    });
  }

  private static async manifests(
    baseDir: string,
    config: ResolvedConfig,
    trustProject: boolean,
  ): Promise<PluginManifest[]> {
    const log = new TerminalLogger(false);
    const manifests: PluginManifest[] = [];

    for (const reference of config.plugins) {
      const plugin = await PluginLoader.load(reference, {
        baseDir,
        resolveFrom: [CliManifest.DIR],
        trustProject,
        log,
      });

      manifests.push(plugin.manifest);
      await plugin.dispose();
    }

    return [...manifests, SensitiveRules.MANIFEST, SourceTextRules.MANIFEST];
  }

  private static json(manifests: readonly PluginManifest[], active: ActiveRules): string {
    const rules = manifests.flatMap((m) => m.rules.map((r) => ({ ...r, enabled: active.has(r.id) })));

    return `${JSON.stringify(rules, null, 2)}\n`;
  }

  private static text(manifests: readonly PluginManifest[], active: ActiveRules): string {
    const plugins = manifests.map((m) => {
      const about = Style.dim(`(${m.id} ${m.version}, ${m.rules.length} rules)`);
      const rules = m.rules.map((r) => RulesCommand.rule(r, active));

      return `\n${Style.bold(m.name)} ${about}\n${rules.join("")}`;
    });

    return `${plugins.join("")}\n`;
  }

  private static rule(r: RuleDefinition, active: ActiveRules): string {
    const state = active.has(r.id) ? " " : Style.dim("off");
    const severity = active.get(r.id)?.severity ?? r.severity;

    return `  ${state.padEnd(3)} ${r.id.padEnd(42)} ${r.type.padEnd(13)} ${severity.padEnd(8)} ${r.name}\n`;
  }
}
