import type { FileAnalysis, LanguagePlugin } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

let plugin: LanguagePlugin | undefined;

/** Analyses a C# snippet with every rule enabled. */
export async function analyzeSnippet(
  code: string,
  options: { params?: Record<string, Record<string, number | string | boolean>> } = {},
): Promise<FileAnalysis> {
  plugin ??= await createPlugin();
  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...options.params?.[r.id] },
  }));
  const file = { path: "Snippet.cs", absolutePath: "/virtual/Snippet.cs", language: "csharp" };

  return plugin.analyzeFile({ file, content: code, rules });
}

/** The lines on which a rule reports a snippet. */
export async function linesOf(id: string, code: string): Promise<number[]> {
  const { issues } = await analyzeSnippet(code);

  return issues.filter((i) => i.ruleId === `csharp:${id}`).map((i) => i.range.startLine);
}

/** The lines on which a rule reports a list of statements, numbered from 1. */
export const inMethod = async (id: string, statements: string[], signature = "void M()") =>
  (await linesOf(id, `class A { ${signature} {\n${statements.join("\n")}\n} }`)).map((line) => line - 1);
