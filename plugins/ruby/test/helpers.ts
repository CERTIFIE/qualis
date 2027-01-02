import type { FileAnalysis, LanguagePlugin } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

type Params = Record<string, Record<string, number | string | boolean>>;

const created: Promise<LanguagePlugin> = Promise.resolve(createPlugin());

/** The enabled rules of a plugin, with their default parameters. */
export const everyRule = (of: LanguagePlugin, params: Params = {}) =>
  of.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...params[r.id] },
  }));

/** Analyses a Ruby snippet, or a template when the path ends with `.erb`, with every rule enabled. */
export async function analyzeSnippet(
  code: string,
  options: { params?: Params; path?: string } = {},
): Promise<FileAnalysis> {
  const plugin = await created;
  const path = options.path ?? "snippet.rb";
  const file = { path, absolutePath: `/virtual/${path}`, language: path.endsWith(".erb") ? "erb" : "ruby" };

  return plugin.analyzeFile({ file, content: code, rules: everyRule(plugin, options.params) });
}

/** The lines on which a rule reports a snippet. */
export async function linesOf(id: string, code: string, path?: string): Promise<number[]> {
  const { issues } = await analyzeSnippet(code, { path });

  return issues.filter((i) => i.ruleId === `ruby:${id}`).map((i) => i.range.startLine);
}
