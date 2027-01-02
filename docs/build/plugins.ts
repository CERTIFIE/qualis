// The plugins whose rules the documentation describes.
import { PluginLoader, SensitiveRules, SourceTextRules } from "@qualis/core";
import createTypeScriptPlugin from "@qualis/plugin-typescript";
import createCSharpPlugin from "@qualis/plugin-csharp";
import createRubyPlugin from "@qualis/plugin-ruby";
import createRuboCopPack from "@qualis/plugin-rubocop";
import createBrakemanPack from "@qualis/plugin-brakeman";
import createEslintPack from "@qualis/plugin-eslint";
import type { IssueType, PluginManifest, RuleDefinition, Severity } from "@qualis/schema";
import type { DocBadgeTone } from "../types/doc-tree.ts";
import { DOCS } from "./settings.ts";

/** A rule with the plugin that publishes it. */
export type DocRule = RuleDefinition & { plugin: PluginManifest };

/**
 * The Roslyn rule pack runs as a .NET process: read its manifest through the host. The helper is this repository's
 * own build and only describes its rules here, so the documentation folder is trusted.
 */
export async function roslynManifest(): Promise<PluginManifest | undefined> {
  const handle = await PluginLoader.load("@qualis/plugin-roslyn", {
    baseDir: DOCS,
    resolveFrom: [DOCS],
    trustProject: true,
    log: { log: () => undefined },
  });

  try {
    if (handle.manifest.rules.length === 0) {
      console.warn(
        "Roslyn rule pack unavailable (.NET 10 or the helper build is missing): its rules are not documented.",
      );

      return undefined;
    }

    return handle.manifest;
  } finally {
    await handle.dispose();
  }
}

export const plugins = [
  createTypeScriptPlugin(),
  await createCSharpPlugin(),
  await createRubyPlugin(),
  createEslintPack(),
  await roslynManifest(),
  createRuboCopPack(),
  createBrakemanPack(),
  SensitiveRules.MANIFEST,
  SourceTextRules.MANIFEST,
].filter((p): p is PluginManifest => p !== undefined);
export const allRules: DocRule[] = plugins.flatMap((p) => p.rules.map((rule) => ({ ...rule, plugin: p })));
export const ruleUrl = (rule: DocRule): string => `rules/${rule.plugin.id}/${rule.id.split(":")[1]}.html`;

/** The folders of the rules that are in the core. */
const CORE_FOLDERS: Readonly<Record<string, string>> = {
  [SensitiveRules.PLUGIN_ID]: "packages/core/src/sensitive",
  [SourceTextRules.PLUGIN_ID]: "packages/core/src/source-text",
};

/** The folder of the code of a plugin. */
export const pluginFolder = ({ id }: PluginManifest): string => CORE_FOLDERS[id] ?? `plugins/${id}`;

export const TYPE_ORDER: readonly IssueType[] = ["vulnerability", "security-hotspot", "bug", "code-smell"];
export const SEVERITY_ORDER: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];
/** How the rule pages mark a rule type: vulnerabilities as danger, hotspots as warning, bugs as accent. */
export const TYPE_TONE: Record<IssueType, DocBadgeTone> = {
  vulnerability: "danger",
  "security-hotspot": "warning",
  bug: "accent",
  "code-smell": "plain",
};
