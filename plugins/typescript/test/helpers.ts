import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll } from "vitest";
import type { FileAnalysis, LanguagePlugin } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";

const dir = mkdtempSync(path.join(tmpdir(), "qualis-ts-"));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A project with the types of Node.js installed. */
const withNodeTypes = path.join(dir, "with-node-types");
const NODE_TYPES = realpathSync(fileURLToPath(new URL("../../../node_modules/@types/node", import.meta.url)));

mkdirSync(path.join(withNodeTypes, "node_modules/@types"), { recursive: true });
symlinkSync(NODE_TYPES, path.join(withNodeTypes, "node_modules/@types/node"), "junction");

let counter = 0;
const silent = { log: () => undefined };

/** Analyses a snippet with every rule enabled (type information included). */
export async function analyzeSnippet(
  code: string,
  options: {
    ext?: string;
    params?: Record<string, Record<string, number | string | boolean>>;
    typeCheck?: boolean;
    nodeTypes?: boolean;
  } = {},
): Promise<FileAnalysis> {
  const baseDir = options.nodeTypes ? withNodeTypes : dir;
  const file = path.join(baseDir, `snippet${counter++}${options.ext ?? ".ts"}`);

  writeFileSync(file, code);
  const plugin: LanguagePlugin = createPlugin();
  const pluginFile = { path: path.basename(file), absolutePath: file, language: "typescript" };

  await plugin.prepare?.({
    baseDir,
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
