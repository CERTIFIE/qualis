import type { FileAnalysis, LanguagePlugin } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

const created: Promise<LanguagePlugin> = Promise.resolve(createPlugin());

/** Analyses a C# snippet, or a Razor page by its path, with every rule enabled. */
export async function analyzeSnippet(
  code: string,
  options: { params?: Record<string, Record<string, number | string | boolean>>; path?: string } = {},
): Promise<FileAnalysis> {
  const plugin = await created;
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...options.params?.[r.id] },
  }));
  const path = options.path ?? "Snippet.cs";
  const file = { path, absolutePath: `/virtual/${path}`, language: path.endsWith(".cs") ? "csharp" : "razor" };

  return plugin.analyzeFile({ file, content: code, rules });
}

/** The lines on which a rule reports a snippet. */
export async function linesOf(id: string, code: string, path?: string): Promise<number[]> {
  const { issues } = await analyzeSnippet(code, { path });

  return issues.filter((i) => i.ruleId === `csharp:${id}`).map((i) => i.range.startLine);
}

/** The lines on which a rule reports a list of statements, numbered from 1. */
export const inMethod = async (id: string, statements: string[], signature = "void M()") =>
  (await linesOf(id, `class A { ${signature} {\n${statements.join("\n")}\n} }`)).map((line) => line - 1);
