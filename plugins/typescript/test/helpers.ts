import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll } from "vitest";
import type { FileAnalysis, LanguagePlugin } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

const dir = mkdtempSync(path.join(tmpdir(), "qualis-ts-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

let counter = 0;
const silent = { log: () => undefined };

/** Analyses a snippet with every rule enabled (type information included). */
export async function analyzeSnippet(
  code: string,
  options: {
    ext?: string;
    params?: Record<string, Record<string, number | string | boolean>>;
    typeCheck?: boolean;
  } = {},
): Promise<FileAnalysis> {
  const file = path.join(dir, `snippet${counter++}${options.ext ?? ".ts"}`);

  writeFileSync(file, code);
  const plugin: LanguagePlugin = createPlugin();
  const pluginFile = { path: path.basename(file), absolutePath: file, language: "typescript" };

  await plugin.prepare?.({
    baseDir: dir,
    files: [pluginFile],
    rules: [],
    options: options.typeCheck === false ? { typeCheck: false } : {},
    log: silent,
  });

  const rules = plugin.rules.map((r) => ({
    id: r.id,
    params: { ...Object.fromEntries((r.params ?? []).map((p) => [p.name, p.default])), ...options.params?.[r.id] },
  }));

  return plugin.analyzeFile({ file: pluginFile, content: code, rules });
}

/** The lines on which a rule reports a snippet. */
export async function linesOf(
  id: string,
  code: string,
  options: Parameters<typeof analyzeSnippet>[1] = {},
): Promise<number[]> {
  const { issues } = await analyzeSnippet(code, options);

  return issues.filter((i) => i.ruleId === `typescript:${id}`).map((i) => i.range.startLine);
}

/** The same for a list of lines, analysed without type information. */
export async function inLines(id: string, lines: string[]): Promise<number[]> {
  return linesOf(id, lines.join("\n"), { typeCheck: false });
}
